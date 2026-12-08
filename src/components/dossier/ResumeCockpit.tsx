import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRightLeft,
  ArrowUp,
  Briefcase,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  FolderGit2,
  Globe,
  GraduationCap,
  GripVertical,
  Layers,
  Link2,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Printer,
  Ruler,
  Scissors,
  Smile,
  Sparkles,
  Star,
  Trash2,
  User,
  Wrench,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import type {
  BioCustomSection,
  BioCustomStructure,
  BioHeaderProfile,
  BioProjectItem,
  BioSkillGroup,
  BioSkillToken,
  BioSummaryItem,
  BioTimelineEntry,
  DossierBio,
  DossierResume,
  ResumeBulletItem,
  ResumeCustomItem,
  ResumeDisplayConfig,
  ResumeExperienceItem,
  ResumeFormatConfig,
  ResumeJobApplication,
  ResumeJobStatus,
  ResumeMarginPreset,
  ResumeProjectItem,
  ResumeSection,
  ResumeSectionItem,
  ResumeSectionKind,
  ResumeSkillItem,
  ResumeSummaryItem,
} from "../../types/dossier";
import {
  cloneDossierSafe,
  dossierUid,
  isTwoColumnTemplate,
  MARGIN_PRESETS,
  propagateBioHeaderToResumes,
  propagateBioItemToResumes,
  saveCustomSectionToBio,
  saveManualResumeItemToBio,
  slotCustomEntryFromBio,
  slotHeaderFromBio,
  slotProjectFromBio,
  slotSkillFromBio,
  slotSummaryFromBio,
  slotTimelineFromBio,
  syncResumeItemBackToBio,
  syncSkillCategoryToBio,
  type TemplateMeta,
} from "../../lib/dossierUtils";
import {
  createBlankCustomItemForStructure,
  getCustomFieldLabels,
  type CoreSectionCatalogItem,
  type CustomSectionPresetMeta,
} from "../../lib/dossierCustomPresets";
import { resumeToMarkdown, triggerDownloadText } from "../../lib/dossierExport";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  BioSlotPicker,
  type BioSlotAnchorRect,
  type BioSlotTarget,
} from "./BioSlotPicker";
import {
  ResumePaperCanvas,
  type ResumeFocusTarget,
  type ResumeZoomMode,
} from "./ResumePaperCanvas";
import { ResumeTemplatesTab } from "./ResumeTemplatesTab";
import { ResumeDisplayTab } from "./ResumeDisplayTab";
import { ResumeSkillsEditor } from "./ResumeSkillsEditor";
import { AddSectionPopover } from "./AddSectionPopover";
import { CustomSectionControls } from "./CustomSectionControls";
import { CustomItemEditor } from "./CustomItemEditor";
import { HeaderPhotoControl } from "./HeaderPhotoControl";
import {
  ResumePanZoomViewport,
  type ResumePanZoomHandle,
} from "./ResumePanZoomViewport";
import {
  useDossierDnd,
  type DossierDragItemMeta,
  type DossierDropTarget,
} from "./useDossierDnd";
import {
  BioSyncStatusChip,
  DossierDragFloatingPill,
  DossierInsertionLine,
  DossierToolbarBtn,
} from "./DossierUi";
import { DynamicIcon, isLucideIconKey } from "../IconLibrary";
import { IconPicker } from "../IconPicker";

type DesktopLeftTab = "details" | "display" | "templates" | "format" | "jobs";

interface ResumeCockpitProps {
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

function moveArrayItem<T>(arr: T[], from: number, to: number): T[] {
  if (
    from < 0 ||
    to < 0 ||
    from >= arr.length ||
    to >= arr.length ||
    from === to
  ) {
    return arr;
  }
  const next = [...arr];
  const [picked] = next.splice(from, 1);
  next.splice(to, 0, picked);
  return next;
}

function normalizeSafeUrl(url: string): string {
  const trimmed = url.trim();
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

function getSectionIcon(kind: ResumeSectionKind) {
  if (kind === "summary") return FileText;
  if (kind === "experience") return Briefcase;
  if (kind === "education") return GraduationCap;
  if (kind === "projects") return FolderGit2;
  if (kind === "skills") return Wrench;
  return Layers;
}

const SectionIconDisplay: React.FC<{
  section: ResumeSection;
  className?: string;
  style?: React.CSSProperties;
}> = ({ section, className = "w-3.5 h-3.5 shrink-0", style }) => {
  if (section.icon && isLucideIconKey(section.icon)) {
    return <DynamicIcon name={section.icon} className={className} style={style} />;
  }
  const Fallback = getSectionIcon(section.kind);
  return <Fallback className={className} style={style} />;
};

/**
 * Seamless auto-sizing textarea matching Bio View's borderless pitch/summary feel.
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

export const ResumeCockpit: React.FC<ResumeCockpitProps> = ({
  resume,
  bio,
  onBack,
  onUpdateResume,
  onUpdateDossierState,
  onDuplicateResume,
  onExportPdf,
  onToast,
}) => {
  const [desktopTab, setDesktopTab] = useState<DesktopLeftTab>("details");
  // Focused section inside Details rail ("__header__" | section.id)
  const [selectedDetailId, setSelectedDetailId] = useState<string>(
    () => resume.sections[0]?.id ?? "__header__",
  );
  // One-at-a-time expanded entry accordion state
  const [expandedItemId, setExpandedItemId] = useState<string | null>(
    () => resume.sections[0]?.items[0]?.id ?? null,
  );
  // Mobile tab can be "__header__", a section.id, or "templates" | "display" | "format" | "jobs"
  const [mobileTab, setMobileTab] = useState<string>("__header__");
  const [mobileViewMode, setMobileViewMode] = useState<"edit" | "preview">(
    "edit",
  );

  const [slotPickerTarget, setSlotPickerTarget] =
    useState<BioSlotTarget | null>(null);
  const [slotPickerSectionId, setSlotPickerSectionId] = useState<string | null>(
    null,
  );
  const [slotPickerAnchorRect, setSlotPickerAnchorRect] =
    useState<BioSlotAnchorRect | null>(null);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [zoomMode, setZoomMode] = useState<ResumeZoomMode | null>("fit");
  const [liveScale, setLiveScale] = useState(1);
  const [showGuides, setShowGuides] = useState(false);
  const desktopPanZoomRef = useRef<ResumePanZoomHandle | null>(null);
  const mobilePanZoomRef = useRef<ResumePanZoomHandle | null>(null);

  const handleSelectZoomPreset = useCallback((mode: ResumeZoomMode) => {
    setZoomMode(mode);
    if (mode === "fit") {
      desktopPanZoomRef.current?.fitToScreen();
      mobilePanZoomRef.current?.fitToScreen();
    } else {
      const targetScale = parseFloat(mode);
      desktopPanZoomRef.current?.setScale(targetScale);
      mobilePanZoomRef.current?.setScale(targetScale);
    }
  }, []);

  const handleStepZoom = useCallback((dir: "in" | "out") => {
    setZoomMode(null);
    if (dir === "in") {
      desktopPanZoomRef.current?.zoomIn();
      mobilePanZoomRef.current?.zoomIn();
    } else {
      desktopPanZoomRef.current?.zoomOut();
      mobilePanZoomRef.current?.zoomOut();
    }
  }, []);

  const handleCanvasScaleChange = useCallback((scale: number) => {
    setLiveScale(scale);
    setZoomMode((prev) => {
      if (prev === "fit") return "fit";
      if (Math.abs(scale - 0.75) < 0.02) return "0.75";
      if (Math.abs(scale - 1) < 0.02) return "1";
      if (Math.abs(scale - 1.25) < 0.02) return "1.25";
      return null;
    });
  }, []);

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [focusSectionId, setFocusSectionId] = useState<string | null>(null);
  const [focusItemId, setFocusItemId] = useState<string | null>(null);
  const itemElementRefs = useRef<Record<string, HTMLElement | null>>({});

  // Add section catalog popover
  const [addingSectionOpen, setAddingSectionOpen] = useState(false);
  const [addSectionAnchorRect, setAddSectionAnchorRect] =
    useState<BioSlotAnchorRect | null>(null);

  // Sidebar section right-click context menu
  const [sectionContextMenu, setSectionContextMenu] = useState<{
    sectionId: string;
    x: number;
    y: number;
    panel: "menu" | "icon";
  } | null>(null);
  const sectionMenuRef = useRef<HTMLDivElement | null>(null);

  // Auto-fit to 1 page progressive runner
  const [autoFitStep, setAutoFitStep] = useState<number | null>(null);

  // Jobs Hunt inline draft row
  const [jobDraft, setJobDraft] = useState<{
    title: string;
    company: string;
    url: string;
    status: ResumeJobStatus;
  }>({ title: "", company: "", url: "", status: "Pending" });

  useBackHandler(mobileViewMode === "preview", BACK_PRIORITY.MODAL, () =>
    setMobileViewMode("edit"),
  );
  useBackHandler(
    mobileViewMode === "edit" && slotPickerTarget === null,
    BACK_PRIORITY.SUBSCREEN,
    onBack,
  );

  const openSlotPicker = useCallback(
    (
      target: BioSlotTarget,
      sectionId: string | null,
      triggerEl?: HTMLElement | null,
    ) => {
      if (triggerEl) {
        const r = triggerEl.getBoundingClientRect();
        setSlotPickerAnchorRect({
          top: r.top,
          bottom: r.bottom,
          left: r.left,
          right: r.right,
          width: r.width,
          height: r.height,
        });
      } else {
        setSlotPickerAnchorRect(null);
      }
      setSlotPickerSectionId(sectionId);
      setSlotPickerTarget(target);
    },
    [],
  );

  // Keep selectedDetailId valid if sections are deleted
  useEffect(() => {
    if (selectedDetailId === "__header__") return;
    if (!resume.sections.some((s) => s.id === selectedDetailId)) {
      setSelectedDetailId(resume.sections[0]?.id ?? "__header__");
    }
  }, [resume.sections, selectedDetailId]);

  useEffect(() => {
    if (currentPage > pageCount) {
      setCurrentPage(Math.max(1, pageCount));
    }
  }, [currentPage, pageCount]);

  // Dismiss section context menu on Escape or outside pointerdown
  useEffect(() => {
    if (!sectionContextMenu) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (sectionContextMenu.panel === "icon") {
          setSectionContextMenu((cur) =>
            cur ? { ...cur, panel: "menu" } : null,
          );
        } else {
          setSectionContextMenu(null);
        }
      }
    };
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (sectionMenuRef.current?.contains(target)) return;
      setSectionContextMenu(null);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [sectionContextMenu]);

  // Progressive 1-page optimizer loop
  useEffect(() => {
    if (autoFitStep === null) return;
    if (pageCount <= 1) {
      setAutoFitStep(null);
      onToast("Resume fits on 1 page", "success");
      return;
    }
    if (autoFitStep >= 6) {
      setAutoFitStep(null);
      onToast(
        "Tightened spacing & font size as far as readable limits allow",
        "neutral",
      );
      return;
    }

    const timer = window.setTimeout(() => {
      onUpdateResume(resume.id, (prev) => {
        const d = { ...prev.display };
        const f = { ...prev.format };
        if (autoFitStep === 0) {
          d.sectionSpacingPx = Math.max(8, d.sectionSpacingPx - 3);
          d.itemSpacingPx = Math.max(4, d.itemSpacingPx - 2);
        } else if (autoFitStep === 1) {
          d.lineHeight = Math.max(
            1.22,
            Number((d.lineHeight - 0.08).toFixed(2)),
          );
        } else if (autoFitStep === 2) {
          f.marginPreset = "narrow";
          f.marginTopMm = MARGIN_PRESETS.narrow.top;
          f.marginRightMm = MARGIN_PRESETS.narrow.right;
          f.marginBottomMm = MARGIN_PRESETS.narrow.bottom;
          f.marginLeftMm = MARGIN_PRESETS.narrow.left;
        } else if (autoFitStep === 3) {
          d.baseFontSizePt = Math.max(
            8.75,
            Number((d.baseFontSizePt - 0.5).toFixed(2)),
          );
        } else if (autoFitStep === 4) {
          d.sectionSpacingPx = 6;
          d.itemSpacingPx = 3;
          d.lineHeight = 1.2;
        } else if (autoFitStep === 5) {
          f.marginPreset = "custom";
          f.marginTopMm = 8;
          f.marginBottomMm = 8;
          f.marginLeftMm = 9;
          f.marginRightMm = 9;
          d.baseFontSizePt = Math.max(
            8.5,
            Number((d.baseFontSizePt - 0.25).toFixed(2)),
          );
        }
        return { ...prev, display: d, format: f };
      });
      setAutoFitStep((s) => (s === null ? null : s + 1));
    }, 55);

    return () => window.clearTimeout(timer);
  }, [autoFitStep, pageCount, onUpdateResume, resume.id, onToast]);

  const twoColumn = isTwoColumnTemplate(resume.display.templateId);

  // Unified pointer/long-press DnD across sections (cross-column), entries, and bullets
  const handleCommitDnd = useCallback(
    (dragItem: DossierDragItemMeta, target: DossierDropTarget) => {
      if (dragItem.kind === "section") {
        onUpdateResume(resume.id, (prev) => {
          const moving = prev.sections.find((s) => s.id === dragItem.id);
          if (!moving) return prev;
          const nextCol: "main" | "side" =
            target.containerId === "sections:side"
              ? "side"
              : target.containerId === "sections:main"
                ? "main"
                : moving.column;
          const updatedMoving: ResumeSection = { ...moving, column: nextCol };
          const without = prev.sections.filter((s) => s.id !== dragItem.id);
          if (target.type === "item") {
            const targetIdx = without.findIndex(
              (s) => s.id === target.targetId,
            );
            if (targetIdx !== -1) {
              const insertAt =
                target.position === "before" ? targetIdx : targetIdx + 1;
              without.splice(insertAt, 0, updatedMoving);
              return { ...prev, sections: without };
            }
          }
          // Append at end of target column's sections (or end of list)
          if (twoColumn) {
            let lastColIdx = -1;
            without.forEach((s, idx) => {
              if (s.column === nextCol) lastColIdx = idx;
            });
            const insertAt =
              lastColIdx === -1 ? without.length : lastColIdx + 1;
            without.splice(insertAt, 0, updatedMoving);
            return { ...prev, sections: without };
          }
          without.push(updatedMoving);
          return { ...prev, sections: without };
        });
        return;
      }

      if (dragItem.kind === "entry" && dragItem.containerId.startsWith("entry:")) {
        const sectionId = dragItem.containerId.slice("entry:".length);
        onUpdateResume(resume.id, (prev) => ({
          ...prev,
          sections: prev.sections.map((sec) => {
            if (sec.id !== sectionId) return sec;
            const moving = sec.items.find((i) => i.id === dragItem.id);
            if (!moving) return sec;
            const without = sec.items.filter((i) => i.id !== dragItem.id);
            if (target.type === "item") {
              const tIdx = without.findIndex((i) => i.id === target.targetId);
              if (tIdx !== -1) {
                const insertAt = target.position === "before" ? tIdx : tIdx + 1;
                without.splice(insertAt, 0, moving);
                return { ...sec, items: without };
              }
            }
            without.push(moving);
            return { ...sec, items: without };
          }),
        }));
        return;
      }

      if (
        dragItem.kind === "bullet" &&
        dragItem.containerId.startsWith("bullet:")
      ) {
        const itemId = dragItem.containerId.slice("bullet:".length);
        onUpdateResume(resume.id, (prev) => ({
          ...prev,
          sections: prev.sections.map((sec) => ({
            ...sec,
            items: sec.items.map((it) => {
              if (it.id !== itemId || !("bullets" in it) || !Array.isArray(it.bullets)) {
                return it;
              }
              const bullets = it.bullets as ResumeBulletItem[];
              const moving = bullets.find((b) => b.id === dragItem.id);
              if (!moving) return it;
              const without = bullets.filter((b) => b.id !== dragItem.id);
              if (target.type === "item") {
                const tIdx = without.findIndex((b) => b.id === target.targetId);
                if (tIdx !== -1) {
                  const insertAt =
                    target.position === "before" ? tIdx : tIdx + 1;
                  without.splice(insertAt, 0, moving);
                  return { ...it, bullets: without };
                }
              }
              without.push(moving);
              return { ...it, bullets: without };
            }),
          })),
        }));
        return;
      }

      if (
        dragItem.kind === "skillcat" &&
        dragItem.containerId.startsWith("skillcat:")
      ) {
        const secId = dragItem.containerId.slice("skillcat:".length);
        const draggedCat = decodeURIComponent(dragItem.id);
        onUpdateResume(resume.id, (prev) => ({
          ...prev,
          sections: prev.sections.map((sec) => {
            if (sec.id !== secId) return sec;
            const currentOrder: string[] = [];
            const seen = new Set<string>();
            const pushCat = (raw: string) => {
              const clean = raw.trim() || "General";
              if (!seen.has(clean.toLowerCase())) {
                seen.add(clean.toLowerCase());
                currentOrder.push(clean);
              }
            };
            for (const c of sec.skillsConfig?.categoryOrder ?? []) pushCat(c);
            for (const it of sec.items as ResumeSkillItem[]) {
              pushCat(it.category || "General");
            }
            const without = currentOrder.filter(
              (c) => c.toLowerCase() !== draggedCat.toLowerCase(),
            );
            const movedName =
              currentOrder.find(
                (c) => c.toLowerCase() === draggedCat.toLowerCase(),
              ) ?? draggedCat;
            if (target.type === "item") {
              const targetCat = decodeURIComponent(target.targetId);
              const tIdx = without.findIndex(
                (c) => c.toLowerCase() === targetCat.toLowerCase(),
              );
              if (tIdx !== -1) {
                const insertAt = target.position === "before" ? tIdx : tIdx + 1;
                without.splice(insertAt, 0, movedName);
                return {
                  ...sec,
                  skillsConfig: {
                    ...(sec.skillsConfig ?? {}),
                    categoryOrder: without,
                  },
                };
              }
            }
            without.push(movedName);
            return {
              ...sec,
              skillsConfig: {
                ...(sec.skillsConfig ?? {}),
                categoryOrder: without,
              },
            };
          }),
        }));
        return;
      }

      if (
        dragItem.kind === "skill" &&
        dragItem.containerId.startsWith("skill:")
      ) {
        const secId = dragItem.containerId.split(":")[1];
        const prefix = `skill:${secId}:`;
        if (!target.containerId.startsWith(prefix)) return;
        const targetCat = decodeURIComponent(
          target.containerId.slice(prefix.length),
        );
        onUpdateResume(resume.id, (prev) => ({
          ...prev,
          sections: prev.sections.map((sec) => {
            if (sec.id !== secId) return sec;
            const items = sec.items as ResumeSkillItem[];
            const moving = items.find((i) => i.id === dragItem.id);
            if (!moving) return sec;
            const updatedMoving: ResumeSkillItem = {
              ...moving,
              category: targetCat,
            };
            const without = items.filter((i) => i.id !== dragItem.id);
            if (target.type === "item") {
              const tIdx = without.findIndex((i) => i.id === target.targetId);
              if (tIdx !== -1) {
                const insertAt = target.position === "before" ? tIdx : tIdx + 1;
                without.splice(insertAt, 0, updatedMoving);
                return { ...sec, items: without };
              }
            }
            without.push(updatedMoving);
            return { ...sec, items: without };
          }),
        }));
      }
    },
    [onUpdateResume, resume.id, twoColumn],
  );

  const dnd = useDossierDnd({
    acceptDrop: (dragItem, targetContainerId) => {
      if (dragItem.kind === "section") {
        return (
          targetContainerId === "sections:main" ||
          targetContainerId === "sections:side" ||
          targetContainerId === "sections:all"
        );
      }
      if (dragItem.kind === "skillcat") {
        return targetContainerId === dragItem.containerId;
      }
      if (dragItem.kind === "skill") {
        const secId = dragItem.containerId.split(":")[1];
        return targetContainerId.startsWith(`skill:${secId}:`);
      }
      return dragItem.containerId === targetContainerId;
    },
    onCommitDrop: handleCommitDnd,
  });

  useEffect(() => {
    if (twoColumn) {
      dnd.setContainerOrder(
        "sections:main",
        resume.sections.filter((s) => s.column !== "side").map((s) => s.id),
      );
      dnd.setContainerOrder(
        "sections:side",
        resume.sections.filter((s) => s.column === "side").map((s) => s.id),
      );
    } else {
      dnd.setContainerOrder(
        "sections:all",
        resume.sections.map((s) => s.id),
      );
    }
    for (const sec of resume.sections) {
      dnd.setContainerOrder(
        `entry:${sec.id}`,
        sec.items.map((i) => i.id),
      );
      for (const it of sec.items) {
        if ("bullets" in it && Array.isArray(it.bullets)) {
          dnd.setContainerOrder(
            `bullet:${it.id}`,
            (it.bullets as ResumeBulletItem[]).map((b) => b.id),
          );
        }
      }
    }
  }, [dnd, resume.sections, twoColumn]);

  const patchDisplay = (patch: Partial<ResumeDisplayConfig>) => {
    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      display: { ...prev.display, ...patch },
    }));
  };

  const patchFormat = (patch: Partial<ResumeFormatConfig>) => {
    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      format: { ...prev.format, ...patch },
    }));
  };

  const handleSelectTemplateLayoutOnly = (tpl: TemplateMeta) => {
    // Apply template layout while preserving user's colors and fonts
    patchDisplay({
      templateId: tpl.id,
      ...tpl.layoutDefaults,
    });
    onToast(`Switched layout to ${tpl.name} (kept your colors & fonts)`, "neutral");
  };

  const handleResetTemplateDefaults = (tpl: TemplateMeta) => {
    patchDisplay({
      templateId: tpl.id,
      ...tpl.defaultDisplay,
    });
    onToast(`Applied ${tpl.name} original colors & fonts`, "success");
  };

  // Focus block from live paper click
  const handleFocusBlock = useCallback((target: ResumeFocusTarget) => {
    setDesktopTab("details");
    setMobileViewMode("edit");
    if (target.kind === "header") {
      setSelectedDetailId("__header__");
      setMobileTab("__header__");
      setFocusSectionId("__header__");
      setFocusItemId(null);
      window.setTimeout(() => {
        itemElementRefs.current.__header__?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 45);
      return;
    }

    setSelectedDetailId(target.sectionId);
    setMobileTab(target.sectionId);
    setFocusSectionId(target.sectionId);
    setFocusItemId(target.itemId ?? null);
    if (target.itemId) {
      setExpandedItemId(target.itemId);
    }
    window.setTimeout(() => {
      const refKey = target.itemId || target.sectionId;
      itemElementRefs.current[refKey]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 55);
  }, []);

  // Header editing (with optional 2-way sync)
  const updateHeaderData = (
    updater: (prev: DossierResume["header"]) => DossierResume["header"],
  ) => {
    const nextHeader = updater(resume.header);
    if (nextHeader.linkWithBio && nextHeader.bioHeaderId) {
      onUpdateDossierState(({ bio: prevBio, resumes: prevResumes }) => {
        const now = new Date().toISOString();
        const existingBioHdr = prevBio.headers.find(
          (h) => h.id === nextHeader.bioHeaderId,
        );
        if (!existingBioHdr) {
          return {
            resumes: prevResumes.map((r) =>
              r.id === resume.id
                ? { ...r, header: nextHeader, updatedAt: now }
                : r,
            ),
          };
        }
        const updatedBioHdr: BioHeaderProfile = {
          ...existingBioHdr,
          fullName: nextHeader.fullName,
          headline: nextHeader.headline,
          email: nextHeader.email,
          phone: nextHeader.phone,
          location: nextHeader.location,
          website: nextHeader.website,
          photoUrl: nextHeader.photoUrl,
          links: cloneDossierSafe(nextHeader.links),
          updatedAt: now,
        };
        const nextBio: DossierBio = {
          ...prevBio,
          headers: prevBio.headers.map((h) =>
            h.id === updatedBioHdr.id ? updatedBioHdr : h,
          ),
        };
        const withLocal = prevResumes.map((r) =>
          r.id === resume.id
            ? { ...r, header: nextHeader, updatedAt: now }
            : r,
        );
        return {
          bio: nextBio,
          resumes: propagateBioHeaderToResumes(updatedBioHdr, withLocal),
        };
      });
      return;
    }

    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      header: nextHeader,
    }));
  };

  const handleSaveHeaderToBio = () => {
    onUpdateDossierState(({ bio: prevBio, resumes: prevResumes }) => {
      const now = new Date().toISOString();
      const newBioId = dossierUid("hdr");
      const newHdr: BioHeaderProfile = {
        id: newBioId,
        label: resume.title || "Resume Header",
        fullName: resume.header.fullName,
        headline: resume.header.headline,
        email: resume.header.email,
        phone: resume.header.phone,
        location: resume.header.location,
        website: resume.header.website,
        photoUrl: resume.header.photoUrl,
        links: cloneDossierSafe(resume.header.links),
        updatedAt: now,
      };
      return {
        bio: { ...prevBio, headers: [newHdr, ...prevBio.headers] },
        resumes: prevResumes.map((r) =>
          r.id === resume.id
            ? {
                ...r,
                header: {
                  ...r.header,
                  bioHeaderId: newBioId,
                  linkWithBio: false,
                },
                updatedAt: now,
              }
            : r,
        ),
      };
    });
    onToast("Header saved to Bio", "success");
  };

  const handleToggleHeaderLink = () => {
    const nextLinked = !resume.header.linkWithBio;
    updateHeaderData((h) => ({ ...h, linkWithBio: nextLinked }));
    onToast(
      nextLinked
        ? "Header linked with Bio (2-way sync)"
        : "Header unlinked (local copy)",
      "neutral",
    );
  };

  // Section item update with 2-way Bio sync when linkWithBio === true
  const updateSectionItem = (
    sectionId: string,
    itemId: string,
    updater: (prev: ResumeSectionItem) => ResumeSectionItem,
  ) => {
    const sec = resume.sections.find((s) => s.id === sectionId);
    const oldItem = sec?.items.find((i) => i.id === itemId);
    if (!sec || !oldItem) return;
    const nextItem = updater(oldItem);

    if (nextItem.linkWithBio && nextItem.bioSourceId) {
      onUpdateDossierState(({ bio: prevBio, resumes: prevResumes }) => {
        const now = new Date().toISOString();
        const withLocal = prevResumes.map((r) =>
          r.id === resume.id
            ? {
                ...r,
                sections: r.sections.map((s) =>
                  s.id === sectionId
                    ? {
                        ...s,
                        items: s.items.map((it) =>
                          it.id === itemId ? nextItem : it,
                        ),
                      }
                    : s,
                ),
                updatedAt: now,
              }
            : r,
        );
        const syncedBio = syncResumeItemBackToBio(
          prevBio,
          sec.kind,
          nextItem as ResumeSummaryItem,
        );
        const propagatedResumes = propagateBioItemToResumes(
          syncedBio,
          nextItem.bioSourceId!,
          withLocal,
        );
        return {
          bio: syncedBio,
          resumes: propagatedResumes,
        };
      });
      return;
    }

    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              items: s.items.map((it) => (it.id === itemId ? nextItem : it)),
            }
          : s,
      ),
    }));
  };

  const handleToggleItemLink = (
    sectionId: string,
    item: ResumeSectionItem,
  ) => {
    const nextLinked = !item.linkWithBio;
    updateSectionItem(sectionId, item.id, (prev) => ({
      ...prev,
      linkWithBio: nextLinked,
    }));
    onToast(
      nextLinked
        ? "Linked with Bio (2-way sync enabled)"
        : "Unlinked (local resume copy)",
      "neutral",
    );
  };

  const handleSaveItemToBio = (
    section: ResumeSection,
    item: ResumeSectionItem,
  ) => {
    onUpdateDossierState(({ bio: prevBio, resumes: prevResumes }) => {
      const {
        nextBio,
        newBioSourceId,
        extraBioGroupId,
        extraBioCustomSectionId,
      } = saveManualResumeItemToBio(
        prevBio,
        section,
        item as ResumeSummaryItem,
      );
      const now = new Date().toISOString();
      const nextResumes = prevResumes.map((r) =>
        r.id === resume.id
          ? {
              ...r,
              sections: r.sections.map((s) =>
                s.id === section.id
                  ? {
                      ...s,
                      bioCustomSectionId:
                        extraBioCustomSectionId ?? s.bioCustomSectionId,
                      items: s.items.map((it) =>
                        it.id === item.id
                          ? ({
                              ...it,
                              bioSourceId: newBioSourceId,
                              linkWithBio: false,
                              ...(extraBioGroupId
                                ? { bioGroupId: extraBioGroupId }
                                : {}),
                              ...(extraBioCustomSectionId
                                ? {
                                    bioCustomSectionId: extraBioCustomSectionId,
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
    onToast("Saved to Bio View", "success");
  };

  const handleSyncCategoryToBio = (sectionId: string, categoryName: string) => {
    let summaryMsg = `Synced "${categoryName}" to Bio`;
    onUpdateDossierState(({ bio: prevBio, resumes: prevResumes }) => {
      const { nextBio, nextResumes, createdGroup, addedCount } =
        syncSkillCategoryToBio(
          prevBio,
          prevResumes,
          resume.id,
          sectionId,
          categoryName,
        );
      summaryMsg = createdGroup
        ? `Saved "${categoryName}" category to Bio`
        : addedCount > 0
          ? `Synced "${categoryName}" (+${addedCount} skill${addedCount > 1 ? "s" : ""}) to Bio`
          : `Linked "${categoryName}" with Bio`;
      return { bio: nextBio, resumes: nextResumes };
    });
    onToast(summaryMsg, "success");
  };

  const updateSection = (
    sectionId: string,
    updater: (prev: ResumeSection) => ResumeSection,
  ) => {
    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? updater(s) : s)),
    }));
  };

  const addManualItemToSection = (section: ResumeSection) => {
    let created: ResumeSectionItem;
    if (section.kind === "summary") {
      created = {
        id: dossierUid("rit"),
        linkWithBio: false,
        titleTag: "Custom Summary",
        targetRole: resume.targetRole,
        text: "",
      };
    } else if (
      section.kind === "experience" ||
      section.kind === "education"
    ) {
      created = {
        id: dossierUid("rit"),
        linkWithBio: false,
        title: section.kind === "education" ? "Degree / Program" : "Role Title",
        organization: "",
        location: "",
        startDate: "",
        endDate: "",
        summary: "",
        bullets: [{ id: dossierUid("rb"), text: "" }],
      };
    } else if (section.kind === "projects") {
      created = {
        id: dossierUid("rit"),
        linkWithBio: false,
        name: "Project Name",
        roleOrContext: "",
        timeframe: "",
        summary: "",
        links: [],
        techStack: [],
        bullets: [{ id: dossierUid("rb"), text: "" }],
      };
    } else if (section.kind === "skills") {
      created = {
        id: dossierUid("rit"),
        linkWithBio: false,
        name: "New Skill",
        category: "General",
      };
    } else {
      const structure = section.customStructure ?? "entries";
      created = createBlankCustomItemForStructure(
        structure,
        section.customPresetId,
      );
    }

    updateSection(section.id, (s) => ({
      ...s,
      items: [...s.items, created],
    }));
    setExpandedItemId(created.id);
    setFocusItemId(created.id);
  };

  const openAddSectionCatalog = (triggerEl?: HTMLElement | null) => {
    if (triggerEl) {
      const r = triggerEl.getBoundingClientRect();
      setAddSectionAnchorRect({
        top: r.top,
        bottom: r.bottom,
        left: r.left,
        right: r.right,
        width: r.width,
        height: r.height,
      });
    } else {
      setAddSectionAnchorRect(null);
    }
    setAddingSectionOpen(true);
  };

  const handleSelectSectionPreset = (preset: CustomSectionPresetMeta) => {
    const firstBlank = createBlankCustomItemForStructure(
      preset.structure,
      preset.id,
    );
    const newSec: ResumeSection = {
      id: dossierUid("sec"),
      kind: "custom",
      title: preset.title,
      column: twoColumn ? preset.defaultColumn : "main",
      hidden: false,
      customStructure: preset.structure,
      customPresetId: preset.id,
      customConfig: { ...preset.defaultConfig },
      items: [firstBlank],
    };
    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      sections: [...prev.sections, newSec],
    }));
    setSelectedDetailId(newSec.id);
    setMobileTab(newSec.id);
    setFocusSectionId(newSec.id);
    setExpandedItemId(firstBlank.id);
    onToast(`Added ${preset.title} section`, "success");
  };

  const handleSelectCoreSection = (core: CoreSectionCatalogItem) => {
    const newSec: ResumeSection = {
      id: dossierUid("sec"),
      kind: core.kind,
      title: core.title,
      column: twoColumn ? core.defaultColumn : "main",
      hidden: false,
      items: [],
    };
    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      sections: [...prev.sections, newSec],
    }));
    setSelectedDetailId(newSec.id);
    setMobileTab(newSec.id);
    setFocusSectionId(newSec.id);
    setExpandedItemId(null);
    onToast(`Added ${core.title} section`, "success");
  };

  const handleCreateBlankCustom = (
    title: string,
    structure: BioCustomStructure,
  ) => {
    const firstBlank = createBlankCustomItemForStructure(structure, "custom");
    const defaultLayout =
      structure === "tags"
        ? "chips"
        : structure === "kv"
          ? "grid"
          : structure === "prose"
            ? "prose"
            : "list";
    const newSec: ResumeSection = {
      id: dossierUid("sec"),
      kind: "custom",
      title,
      column: twoColumn ? "side" : "main",
      hidden: false,
      customStructure: structure,
      customPresetId: "custom",
      customConfig: {
        layout: defaultLayout,
        columns: defaultLayout === "grid" ? 2 : 1,
        separator: "dot",
        showDates: true,
        showSubtitles: true,
        showBullets: true,
      },
      items: [firstBlank],
    };
    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      sections: [...prev.sections, newSec],
    }));
    setSelectedDetailId(newSec.id);
    setMobileTab(newSec.id);
    setFocusSectionId(newSec.id);
    setExpandedItemId(firstBlank.id);
  };

  const handleSaveCustomSectionToBio = (section: ResumeSection) => {
    let message = `Saved "${section.title}" to Bio`;
    onUpdateDossierState(({ bio: prevBio, resumes: prevResumes }) => {
      const { nextBio, nextResumes, createdSection, syncedCount } =
        saveCustomSectionToBio(prevBio, prevResumes, resume.id, section.id);
      message = createdSection
        ? `Saved "${section.title}" section to Bio View`
        : syncedCount > 0
          ? `Synced "${section.title}" (+${syncedCount} item${syncedCount > 1 ? "s" : ""}) to Bio`
          : `Linked "${section.title}" with Bio`;
      return { bio: nextBio, resumes: nextResumes };
    });
    onToast(message, "success");
  };

  const handleDuplicateSection = (section: ResumeSection) => {
    const duplicatedItems = section.items.map((it) => {
      const cloned = cloneDossierSafe(it);
      if ("bullets" in cloned && Array.isArray(cloned.bullets)) {
        cloned.bullets = cloned.bullets.map((b) => ({
          ...b,
          id: dossierUid("rb"),
        }));
      }
      return {
        ...cloned,
        id: dossierUid("rit"),
        linkWithBio: false,
      };
    });
    const copySec: ResumeSection = {
      ...cloneDossierSafe(section),
      id: dossierUid("sec"),
      title: `${section.title} (Copy)`,
      items: duplicatedItems,
    };
    onUpdateResume(resume.id, (prev) => {
      const idx = prev.sections.findIndex((s) => s.id === section.id);
      const next = [...prev.sections];
      next.splice(idx >= 0 ? idx + 1 : next.length, 0, copySec);
      return { ...prev, sections: next };
    });
    setSelectedDetailId(copySec.id);
    setMobileTab(copySec.id);
    setExpandedItemId(duplicatedItems[0]?.id ?? null);
    onToast(`Duplicated "${section.title}"`, "success");
  };

  const handleDeleteSection = (section: ResumeSection) => {
    const remaining = resume.sections.filter((s) => s.id !== section.id);
    const oldIdx = resume.sections.findIndex((s) => s.id === section.id);
    const fallbackSection =
      remaining[Math.min(oldIdx, remaining.length - 1)] ?? null;
    onUpdateResume(resume.id, (prev) => ({
      ...prev,
      sections: prev.sections.filter((s) => s.id !== section.id),
    }));
    if (selectedDetailId === section.id) {
      setSelectedDetailId(fallbackSection?.id ?? "__header__");
    }
    if (mobileTab === section.id) {
      setMobileTab(fallbackSection?.id ?? "__header__");
    }
    onToast(`Deleted "${section.title}"`, "neutral");
  };

  // BioSlotPicker already slotted IDs for the active target
  const pickerSlottedIds = useMemo(() => {
    const set = new Set<string>();
    if (!slotPickerTarget) return set;
    if (slotPickerTarget.kind === "header") {
      if (resume.header.bioHeaderId) set.add(resume.header.bioHeaderId);
      return set;
    }
    const targetSec = resume.sections.find((s) => s.id === slotPickerSectionId);
    if (!targetSec) return set;
    for (const it of targetSec.items) {
      if ("bioSourceId" in it && it.bioSourceId) set.add(it.bioSourceId);
    }
    return set;
  }, [
    slotPickerTarget,
    slotPickerSectionId,
    resume.header.bioHeaderId,
    resume.sections,
  ]);

  // All Bio skills flattened for autocomplete
  const allBioSkills = useMemo(() => {
    const out: { token: BioSkillToken; group: BioSkillGroup }[] = [];
    for (const g of bio.skillGroups) {
      for (const tok of g.skills) {
        out.push({ token: tok, group: g });
      }
    }
    return out;
  }, [bio.skillGroups]);

  // Export handlers
  const markExported = () => {
    onUpdateResume(resume.id, { lastExportedAt: new Date().toISOString() });
  };

  const handlePrintPdf = () => {
    setExportMenuOpen(false);
    markExported();
    onExportPdf(resume);
  };

  const handleCopyMarkdown = async () => {
    setExportMenuOpen(false);
    try {
      await navigator.clipboard.writeText(resumeToMarkdown(resume));
      markExported();
      onToast("Resume Markdown copied", "success");
    } catch {
      onToast("Unable to access clipboard", "error");
    }
  };

  const handleDownloadMarkdown = () => {
    setExportMenuOpen(false);
    const slug = (resume.title || "resume")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    triggerDownloadText(
      `${slug || "resume"}.md`,
      resumeToMarkdown(resume),
      "text/markdown",
    );
    markExported();
    onToast("Markdown downloaded", "success");
  };

  // ============================================================================
  // Upgraded Focused Header & Contact Editor (Bio-View inspired clean card)
  // ============================================================================
  const renderFocusedHeaderEditor = () => (
    <div
      ref={(el) => {
        itemElementRefs.current.__header__ = el;
      }}
      className="space-y-4 pb-10"
    >
      {/* Top Section Action Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold tracking-tight">
            Header & Contact
          </h3>
          <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
            Personal identity and contact lines for this resume
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <BioSyncStatusChip
            hasBioSource={Boolean(resume.header.bioHeaderId)}
            linked={resume.header.linkWithBio}
            onToggleLink={handleToggleHeaderLink}
            onSaveToBio={handleSaveHeaderToBio}
          />
          <button
            type="button"
            onClick={(e) =>
              openSlotPicker({ kind: "header" }, null, e.currentTarget)
            }
            className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>Slot from Bio</span>
          </button>
        </div>
      </div>

      {/* Borderless Bio-style Header Card */}
      <div
        className="rounded-xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor:
            focusSectionId === "__header__"
              ? "var(--accent)"
              : "var(--border-subtle)",
        }}
      >
        <div className="px-4 pt-4 pb-3 space-y-3">
          <HeaderPhotoControl
            mode="resume"
            photoUrl={resume.header.photoUrl}
            showPhoto={resume.header.showPhoto}
            photoShape={resume.header.photoShape}
            photoSize={resume.header.photoSize}
            photoPosition={resume.header.photoPosition}
            onChange={(patch) => updateHeaderData((h) => ({ ...h, ...patch }))}
            onToast={onToast}
          />

          <div className="space-y-0.5">
            <input
              type="text"
              value={resume.header.fullName}
              onChange={(e) =>
                updateHeaderData((h) => ({ ...h, fullName: e.target.value }))
              }
              placeholder="Full Name"
              className="w-full text-base font-semibold tracking-tight bg-transparent focus:outline-none rounded-md px-2 -mx-2 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] transition-colors"
            />
            <input
              type="text"
              value={resume.header.headline}
              onChange={(e) =>
                updateHeaderData((h) => ({ ...h, headline: e.target.value }))
              }
              placeholder="Role headline or tagline..."
              className="w-full text-xs font-medium bg-transparent focus:outline-none rounded-md px-2 -mx-2 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] transition-colors"
              style={{ color: "var(--text-secondary)" }}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                value={resume.header.email}
                onChange={(e) =>
                  updateHeaderData((h) => ({ ...h, email: e.target.value }))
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
                value={resume.header.phone}
                onChange={(e) =>
                  updateHeaderData((h) => ({ ...h, phone: e.target.value }))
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
                value={resume.header.location}
                onChange={(e) =>
                  updateHeaderData((h) => ({ ...h, location: e.target.value }))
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
                value={resume.header.website}
                onChange={(e) =>
                  updateHeaderData((h) => ({ ...h, website: e.target.value }))
                }
                placeholder="Website / Portfolio"
                className="w-full bg-transparent focus:outline-none min-w-0"
              />
            </label>
          </div>
        </div>

        {/* Links Footer Strip */}
        <div
          className="px-4 py-2.5 border-t flex flex-wrap items-center gap-2"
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
          {resume.header.links.map((lnk) => (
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
                  updateHeaderData((h) => ({
                    ...h,
                    links: h.links.map((l) =>
                      l.id === lnk.id ? { ...l, label: e.target.value } : l,
                    ),
                  }))
                }
                placeholder="Label"
                className="w-20 font-medium bg-transparent focus:outline-none"
              />
              <span style={{ color: "var(--border-subtle)" }}>/</span>
              <input
                type="text"
                value={lnk.url}
                onChange={(e) =>
                  updateHeaderData((h) => ({
                    ...h,
                    links: h.links.map((l) =>
                      l.id === lnk.id ? { ...l, url: e.target.value } : l,
                    ),
                  }))
                }
                placeholder="https://..."
                className="w-36 bg-transparent focus:outline-none"
                style={{ color: "var(--text-secondary)" }}
              />
              <button
                type="button"
                onClick={() =>
                  updateHeaderData((h) => ({
                    ...h,
                    links: h.links.filter((l) => l.id !== lnk.id),
                  }))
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
              updateHeaderData((h) => ({
                ...h,
                links: [
                  ...h.links,
                  { id: dossierUid("lnk"), label: "", url: "" },
                ],
              }))
            }
            className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
            style={{ color: "var(--accent)" }}
          >
            <Plus className="w-3 h-3" />
            <span>Add link</span>
          </button>
        </div>
      </div>
    </div>
  );

  // ============================================================================
  // Upgraded Reorderable Bullet List Editor (Grip + Long-press DnD + Arrows)
  // ============================================================================
  const renderEditableBullets = (
    itemId: string,
    bullets: ResumeBulletItem[],
    onUpdateBullets: (next: ResumeBulletItem[]) => void,
    placeholderPrefix = "Impact bullet",
  ) => {
    const bulletContainerId = `bullet:${itemId}`;
    return (
      <div
        ref={(el) => dnd.registerContainerRef(bulletContainerId, el)}
        className="space-y-1.5 pt-2 border-t"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        {bullets.map((b, bIdx) => {
          const insertPos = dnd.getItemInsertionPosition(bulletContainerId, b.id);
          const isDragging =
            dnd.activeDrag?.item.kind === "bullet" &&
            dnd.activeDrag.item.id === b.id;
          const bulletMeta: DossierDragItemMeta = {
            id: b.id,
            containerId: bulletContainerId,
            kind: "bullet",
            label: b.text || `Bullet ${bIdx + 1}`,
          };
          return (
            <div key={b.id} className="relative">
              {insertPos === "before" && <DossierInsertionLine position="before" />}
              <div
                ref={(el) => dnd.registerItemRef(bulletContainerId, b.id, el)}
                {...dnd.getCardTouchProps(bulletMeta)}
                className="group/bul flex items-start gap-1 rounded-md px-1 -mx-1 py-0.5 hover:bg-[var(--bg-canvas)] transition-colors"
                style={{ opacity: isDragging ? 0.45 : 1 }}
              >
                <span
                  {...dnd.getGripProps(bulletMeta)}
                  className="mt-1.5 shrink-0 cursor-grab opacity-45 group-hover/bul:opacity-90 transition-opacity touch-none"
                  style={{ color: "var(--text-muted)" }}
                  title="Drag bullet to reorder"
                >
                  <GripVertical className="w-3 h-3" />
                </span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateBullets(
                      bullets.map((bul) =>
                        bul.id === b.id ? { ...bul, hidden: !bul.hidden } : bul,
                      ),
                    )
                  }
                  className="mt-1 p-0.5 rounded cursor-pointer shrink-0"
                  style={{
                    color: b.hidden ? "var(--danger)" : "var(--text-muted)",
                  }}
                  title={b.hidden ? "Show bullet" : "Hide bullet"}
                >
                  {b.hidden ? (
                    <EyeOff className="w-3 h-3" />
                  ) : (
                    <Eye className="w-3 h-3" />
                  )}
                </button>

                <AutoResizeTextarea
                  value={b.text}
                  onChange={(text) =>
                    onUpdateBullets(
                      bullets.map((bul) =>
                        bul.id === b.id ? { ...bul, text } : bul,
                      ),
                    )
                  }
                  placeholder={`${placeholderPrefix} ${bIdx + 1}...`}
                  className="flex-1 text-xs leading-relaxed px-1.5 py-0.5 rounded focus:bg-[var(--bg-surface)]"
                  style={{ opacity: b.hidden ? 0.5 : 1 }}
                />

                <div className="flex items-center gap-0.5 mt-0.5 opacity-0 group-hover/bul:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  <button
                    type="button"
                    disabled={bIdx === 0}
                    onClick={() =>
                      onUpdateBullets(moveArrayItem(bullets, bIdx, bIdx - 1))
                    }
                    className="p-0.5 rounded disabled:opacity-25 cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    title="Move bullet up"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    disabled={bIdx === bullets.length - 1}
                    onClick={() =>
                      onUpdateBullets(moveArrayItem(bullets, bIdx, bIdx + 1))
                    }
                    className="p-0.5 rounded disabled:opacity-25 cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    title="Move bullet down"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateBullets(bullets.filter((bul) => bul.id !== b.id))
                    }
                    className="p-0.5 rounded cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    aria-label="Remove bullet"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              </div>
              {insertPos === "after" && <DossierInsertionLine position="after" />}
            </div>
          );
        })}

        <button
          type="button"
          onClick={() =>
            onUpdateBullets([...bullets, { id: dossierUid("rb"), text: "" }])
          }
          className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer pt-0.5"
          style={{ color: "var(--accent)" }}
        >
          <Plus className="w-3 h-3" />
          <span>Add bullet</span>
        </button>
      </div>
    );
  };

  // ============================================================================
  // Borderless Auto-Sizing Entry Cards with Header Band (Bio View style)
  // ============================================================================
  const renderEntryCardBody = (
    kind: ResumeSectionKind,
    item: ResumeSectionItem,
    commit: (fn: (prev: ResumeSectionItem) => ResumeSectionItem) => void,
    sectionMeta?: ResumeSection,
  ) => {
    if (kind === "summary") {
      const s = item as ResumeSummaryItem;
      return (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={s.titleTag}
              onChange={(e) =>
                commit((p) => ({ ...p, titleTag: e.target.value }))
              }
              placeholder="Title tag"
              className="text-xs font-semibold bg-transparent focus:outline-none min-w-[90px] max-w-[180px] rounded px-1.5 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
            />
            <span style={{ color: "var(--text-muted)" }}>·</span>
            <input
              type="text"
              value={s.targetRole}
              onChange={(e) =>
                commit((p) => ({ ...p, targetRole: e.target.value }))
              }
              placeholder="Target role"
              className="text-xs bg-transparent focus:outline-none flex-1 min-w-[120px] rounded px-1.5 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
              style={{ color: "var(--text-secondary)" }}
            />
          </div>
          <AutoResizeTextarea
            value={s.text}
            onChange={(text) => commit((p) => ({ ...p, text }))}
            placeholder="Write a crisp role-tailored career summary..."
            className="text-xs leading-relaxed rounded-lg px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] transition-colors"
            style={{ color: "var(--text-primary)" }}
          />
        </div>
      );
    }

    if (kind === "experience" || kind === "education") {
      const e = item as ResumeExperienceItem;
      return (
        <div className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            <input
              type="text"
              value={e.title}
              onChange={(ev) =>
                commit((p) => ({ ...p, title: ev.target.value }))
              }
              placeholder={
                kind === "education" ? "Degree / Program" : "Role Title"
              }
              className="text-sm font-semibold bg-transparent focus:outline-none rounded-md px-2 -mx-2 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
            />
            <input
              type="text"
              value={e.organization}
              onChange={(ev) =>
                commit((p) => ({ ...p, organization: ev.target.value }))
              }
              placeholder={
                kind === "education" ? "Institution" : "Company / Organization"
              }
              className="text-xs font-medium bg-transparent focus:outline-none rounded-md px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
              style={{ color: "var(--text-secondary)" }}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input
              type="text"
              value={e.startDate}
              onChange={(ev) =>
                commit((p) => ({ ...p, startDate: ev.target.value }))
              }
              placeholder="Start (2022-04)"
              className="w-24 px-2 py-1 rounded-md bg-[var(--bg-canvas)] text-xs focus:outline-none tabular-nums"
            />
            <span style={{ color: "var(--text-muted)" }}>–</span>
            <input
              type="text"
              value={e.current ? "Present" : e.endDate}
              disabled={Boolean(e.current)}
              onChange={(ev) =>
                commit((p) => ({ ...p, endDate: ev.target.value }))
              }
              placeholder="End"
              className="w-24 px-2 py-1 rounded-md bg-[var(--bg-canvas)] text-xs focus:outline-none tabular-nums disabled:opacity-55"
            />
            <label
              className="inline-flex items-center gap-1 text-[11px] cursor-pointer select-none px-1.5"
              style={{ color: "var(--text-muted)" }}
            >
              <input
                type="checkbox"
                checked={Boolean(e.current)}
                onChange={(ev) =>
                  commit((p) => ({
                    ...p,
                    current: ev.target.checked,
                    endDate: ev.target.checked
                      ? "Present"
                      : (p as ResumeExperienceItem).endDate,
                  }))
                }
                className="accent-[var(--accent)]"
              />
              <span>Ongoing</span>
            </label>
            <input
              type="text"
              value={e.location}
              onChange={(ev) =>
                commit((p) => ({ ...p, location: ev.target.value }))
              }
              placeholder="Location"
              className="flex-1 min-w-[110px] px-2 py-1 rounded-md bg-transparent hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] text-xs focus:outline-none"
              style={{ color: "var(--text-secondary)" }}
            />
          </div>

          <AutoResizeTextarea
            value={e.summary ?? ""}
            onChange={(summary) => commit((p) => ({ ...p, summary }))}
            placeholder="Optional 1-line summary or coursework..."
            className="text-xs leading-relaxed rounded-md px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
            style={{ color: "var(--text-secondary)" }}
          />

          {renderEditableBullets(e.id, e.bullets, (bullets) =>
            commit((p) => ({ ...p, bullets })),
          )}
        </div>
      );
    }

    if (kind === "projects") {
      const p = item as ResumeProjectItem;
      return (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <input
              type="text"
              value={p.name}
              onChange={(ev) =>
                commit((pr) => ({ ...pr, name: ev.target.value }))
              }
              placeholder="Project Name"
              className="text-sm font-semibold bg-transparent focus:outline-none min-w-[110px] flex-1 rounded-md px-2 -mx-2 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
            />
            <input
              type="text"
              value={p.roleOrContext}
              onChange={(ev) =>
                commit((pr) => ({ ...pr, roleOrContext: ev.target.value }))
              }
              placeholder="Role / Context"
              className="text-xs bg-transparent focus:outline-none min-w-[100px] flex-1 rounded-md px-2 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
              style={{ color: "var(--text-secondary)" }}
            />
            <input
              type="text"
              value={p.timeframe}
              onChange={(ev) =>
                commit((pr) => ({ ...pr, timeframe: ev.target.value }))
              }
              placeholder="Timeframe"
              className="w-24 text-xs tabular-nums bg-transparent focus:outline-none rounded-md px-2 py-0.5 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
              style={{ color: "var(--text-muted)" }}
            />
          </div>

          <AutoResizeTextarea
            value={p.summary}
            onChange={(summary) => commit((pr) => ({ ...pr, summary }))}
            placeholder="Brief project summary..."
            className="text-xs leading-relaxed rounded-md px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
            style={{ color: "var(--text-primary)" }}
          />

          {/* Tech stack */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span
              className="inline-flex items-center gap-1 text-[11px] font-medium mr-0.5 shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              <Code2 className="w-3 h-3" />
              <span>Tech</span>
            </span>
            {p.techStack.map((tag, tIdx) => (
              <button
                key={`${tag}-${tIdx}`}
                type="button"
                onClick={() =>
                  commit((pr) => ({
                    ...pr,
                    techStack: (pr as ResumeProjectItem).techStack.filter(
                      (_, i) => i !== tIdx,
                    ),
                  }))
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
                  const val = e.currentTarget.value.trim().replace(/,$/, "");
                  if (val && !p.techStack.includes(val)) {
                    commit((pr) => ({
                      ...pr,
                      techStack: [...(pr as ResumeProjectItem).techStack, val],
                    }));
                  }
                  e.currentTarget.value = "";
                }
              }}
            />
          </div>

          {renderEditableBullets(
            p.id,
            p.bullets,
            (bullets) => commit((pr) => ({ ...pr, bullets })),
            "Highlight",
          )}
        </div>
      );
    }

    // Custom item with preset-tailored labels & guided labeled cards
    const c = item as ResumeCustomItem;
    const customFields = getCustomFieldLabels(
      sectionMeta?.customPresetId,
      sectionMeta?.title,
    );
    return (
      <CustomItemEditor
        value={{
          structure: c.structure,
          title: c.title,
          subtitle: c.subtitle,
          dates: c.dates,
          bullets: c.bullets,
          groupName: c.groupName,
          tagNames: c.tagNames,
          heading: c.heading,
          body: c.body,
          label: c.label,
          value: c.value,
          detail: c.detail,
        }}
        fields={customFields}
        onChange={(patch) => commit((p) => ({ ...p, ...patch }))}
        renderBulletsOverride={
          c.structure === "entries"
            ? () =>
                renderEditableBullets(
                  c.id,
                  c.bullets ?? [],
                  (bullets) => commit((p) => ({ ...p, bullets })),
                  customFields.bulletPlaceholder,
                )
            : undefined
        }
      />
    );
  };

  // ============================================================================
  // Render Focused Resume Section (One-at-a-time Accordions + Unified DnD)
  // ============================================================================
  const renderFocusedSection = (sec: ResumeSection) => {
    const secIndex = resume.sections.findIndex((s) => s.id === sec.id);
    const entryContainerId = `entry:${sec.id}`;
    const activeExpandedId = sec.items.some((i) => i.id === expandedItemId)
      ? expandedItemId
      : (sec.items[0]?.id ?? null);

    const headerSummaryMeta = (
      item: ResumeSectionItem,
    ): { title: string; subtitle: string } => {
      if (sec.kind === "summary") {
        const s = item as ResumeSummaryItem;
        return {
          title: s.titleTag || "Summary",
          subtitle: s.targetRole || "",
        };
      }
      if (sec.kind === "experience" || sec.kind === "education") {
        const e = item as ResumeExperienceItem;
        const dates = [e.startDate, e.current ? "Present" : e.endDate]
          .filter(Boolean)
          .join(" – ");
        return {
          title: e.title || e.organization || "Untitled Entry",
          subtitle: [e.organization, dates].filter(Boolean).join(" · "),
        };
      }
      if (sec.kind === "projects") {
        const p = item as ResumeProjectItem;
        return {
          title: p.name || "Untitled Project",
          subtitle: [p.roleOrContext, p.timeframe].filter(Boolean).join(" · "),
        };
      }
      const c = item as ResumeCustomItem;
      const customFields = getCustomFieldLabels(sec.customPresetId, sec.title);
      return {
        title:
          c.title ||
          c.groupName ||
          c.heading ||
          c.label ||
          `Untitled ${customFields.primaryLabel}`,
        subtitle:
          c.subtitle ||
          c.dates ||
          c.value ||
          (c.tagNames?.length ? c.tagNames.slice(0, 3).join(", ") : ""),
      };
    };

    return (
      <div
        ref={(el) => {
          itemElementRefs.current[sec.id] = el;
        }}
        className="space-y-3.5 pb-10"
      >
        {/* Top Section Action Header */}
        <div
          className="pb-2.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <button
              type="button"
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setSectionContextMenu({
                  sectionId: sec.id,
                  x: r.left,
                  y: r.bottom + 6,
                  panel: "icon",
                });
              }}
              className="h-7 w-7 rounded-md border flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Change section icon"
              aria-label="Change section icon"
            >
              <SectionIconDisplay section={sec} className="w-3.5 h-3.5" />
            </button>
            <input
              type="text"
              value={sec.title}
              onChange={(e) =>
                updateSection(sec.id, (s) => ({ ...s, title: e.target.value }))
              }
              className="min-w-[110px] flex-1 bg-transparent text-sm font-semibold focus:outline-none rounded-md px-2 py-0.5 hover:bg-[var(--bg-surface)] focus:bg-[var(--bg-surface)]"
              aria-label="Section heading"
            />
            <span
              className="text-xs tabular-nums shrink-0"
              style={{ color: "var(--text-muted)" }}
            >
              {sec.items.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            {twoColumn && (
              <DossierToolbarBtn
                size="sm"
                onClick={() =>
                  updateSection(sec.id, (s) => ({
                    ...s,
                    column: s.column === "main" ? "side" : "main",
                  }))
                }
                title="Switch column (Main / Side)"
              >
                {sec.column === "side" ? "Side Col" : "Main Col"}
              </DossierToolbarBtn>
            )}

            <button
              type="button"
              onClick={() =>
                updateSection(sec.id, (s) => ({ ...s, hidden: !s.hidden }))
              }
              className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: sec.hidden ? "var(--danger)" : "var(--text-muted)",
              }}
              title={sec.hidden ? "Show section" : "Hide section"}
            >
              {sec.hidden ? (
                <EyeOff className="w-3.5 h-3.5" />
              ) : (
                <Eye className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              disabled={secIndex <= 0}
              onClick={() =>
                onUpdateResume(resume.id, (p) => ({
                  ...p,
                  sections: moveArrayItem(p.sections, secIndex, secIndex - 1),
                }))
              }
              className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer disabled:opacity-35 hidden lg:flex hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
              title="Move section up"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={secIndex >= resume.sections.length - 1}
              onClick={() =>
                onUpdateResume(resume.id, (p) => ({
                  ...p,
                  sections: moveArrayItem(p.sections, secIndex, secIndex + 1),
                }))
              }
              className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer disabled:opacity-35 hidden lg:flex hover:bg-[var(--bg-surface-hover)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
              title="Move section down"
            >
              <ArrowDown className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={(e) =>
                openSlotPicker(
                  {
                    kind: sec.kind,
                    bioCustomSectionId: sec.bioCustomSectionId,
                  },
                  sec.id,
                  e.currentTarget,
                )
              }
              className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Slot Bio</span>
            </button>

            {sec.kind !== "skills" && (
              <DossierToolbarBtn
                size="sm"
                onClick={() => addManualItemToSection(sec)}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </DossierToolbarBtn>
            )}

            {sec.kind === "custom" && (
              <button
                type="button"
                onClick={() =>
                  onUpdateResume(resume.id, (p) => ({
                    ...p,
                    sections: p.sections.filter((s) => s.id !== sec.id),
                  }))
                }
                className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
                title="Remove custom section"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Section Body */}
        {sec.kind === "skills" ? (
          <ResumeSkillsEditor
            sec={sec}
            display={resume.display}
            dnd={dnd}
            allBioSkills={allBioSkills}
            bioSkillTracks={bio.skillTracks}
            onUpdateSection={(updater) => updateSection(sec.id, updater)}
            onUpdateSkillItem={(itemId, updater) =>
              updateSectionItem(sec.id, itemId, (prev) =>
                updater(prev as ResumeSkillItem),
              )
            }
            onToggleLinkSkill={(item) => handleToggleItemLink(sec.id, item)}
            onSaveSkillToBio={(item) => handleSaveItemToBio(sec, item)}
            onSyncCategoryToBio={(catName) =>
              handleSyncCategoryToBio(sec.id, catName)
            }
            onOpenSlotBio={(triggerEl) =>
              openSlotPicker(
                { kind: sec.kind, bioCustomSectionId: sec.bioCustomSectionId },
                sec.id,
                triggerEl,
              )
            }
          />
        ) : (
          <div className="space-y-3">
            {sec.kind === "custom" && (
              <CustomSectionControls
                sec={sec}
                twoColumn={twoColumn}
                onUpdateSection={(updater) => updateSection(sec.id, updater)}
                onSaveSectionToBio={() => handleSaveCustomSectionToBio(sec)}
                onDuplicateSection={() => handleDuplicateSection(sec)}
                onQuickCreatedItem={(newId) => {
                  setExpandedItemId(newId);
                  setFocusItemId(newId);
                }}
              />
            )}
            <div
              ref={(el) => dnd.registerContainerRef(entryContainerId, el)}
              className="space-y-2"
            >
            {sec.items.length === 0 && (
              <div
                className="py-8 px-4 text-center text-xs rounded-lg border border-dashed space-y-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <div>Empty section — pull items from your Bio or add manually.</div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={(e) =>
                      openSlotPicker(
                        {
                          kind: sec.kind,
                          bioCustomSectionId: sec.bioCustomSectionId,
                        },
                        sec.id,
                        e.currentTarget,
                      )
                    }
                    className="h-8 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Slot from Bio</span>
                  </button>
                  <DossierToolbarBtn onClick={() => addManualItemToSection(sec)}>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Blank</span>
                  </DossierToolbarBtn>
                </div>
              </div>
            )}

            {sec.items.map((item, idx) => {
              const isExpanded = activeExpandedId === item.id;
              const insertPos = dnd.getItemInsertionPosition(
                entryContainerId,
                item.id,
              );
              const isDragging =
                dnd.activeDrag?.item.kind === "entry" &&
                dnd.activeDrag.item.id === item.id;
              const { title, subtitle } = headerSummaryMeta(item);
              const entryMeta: DossierDragItemMeta = {
                id: item.id,
                containerId: entryContainerId,
                kind: "entry",
                label: title,
              };

              return (
                <div key={item.id} className="relative">
                  {insertPos === "before" && <DossierInsertionLine position="before" />}
                  <article
                    ref={(el) => {
                      itemElementRefs.current[item.id] = el;
                      dnd.registerItemRef(entryContainerId, item.id, el);
                    }}
                    {...dnd.getCardTouchProps(entryMeta)}
                    className="group rounded-lg border overflow-hidden transition-colors"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor:
                        focusItemId === item.id || isExpanded
                          ? "var(--border-strong)"
                          : "var(--border-subtle)",
                      opacity: isDragging ? 0.45 : item.hidden ? 0.58 : 1,
                    }}
                  >
                    {/* Accordion Header Strip (click toggles expand) */}
                    <div
                      onClick={() => {
                        setExpandedItemId((cur) =>
                          cur === item.id ? null : item.id,
                        );
                        setFocusItemId(item.id);
                      }}
                      className="px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        backgroundColor: isExpanded
                          ? "var(--bg-surface-subtle)"
                          : "transparent",
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <span
                          {...dnd.getGripProps(entryMeta)}
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0 cursor-grab opacity-45 hover:opacity-100 touch-none"
                          style={{ color: "var(--text-muted)" }}
                          title="Drag entry to reorder"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0 flex-1 flex items-baseline gap-1.5">
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {title}
                          </span>
                          {subtitle && (
                            <span
                              className="text-[11px] truncate hidden sm:inline"
                              style={{ color: "var(--text-muted)" }}
                            >
                              · {subtitle}
                            </span>
                          )}
                        </div>
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="shrink-0 flex items-center gap-1.5"
                        >
                          <BioSyncStatusChip
                            hasBioSource={Boolean(
                              "bioSourceId" in item && item.bioSourceId,
                            )}
                            linked={Boolean(item.linkWithBio)}
                            onToggleLink={() =>
                              handleToggleItemLink(sec.id, item)
                            }
                            onSaveToBio={() => handleSaveItemToBio(sec, item)}
                          />
                        </div>
                        {item.hidden && (
                          <span
                            className="text-[11px] font-medium shrink-0"
                            style={{ color: "var(--danger)" }}
                          >
                            Hidden
                          </span>
                        )}
                      </div>

                      {/* Right Actions */}
                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              updateSection(sec.id, (s) => ({
                                ...s,
                                items: moveArrayItem(s.items, idx, idx - 1),
                              }))
                            }
                            className="p-1 rounded disabled:opacity-25 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{ color: "var(--text-muted)" }}
                            title="Move entry up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === sec.items.length - 1}
                            onClick={() =>
                              updateSection(sec.id, (s) => ({
                                ...s,
                                items: moveArrayItem(s.items, idx, idx + 1),
                              }))
                            }
                            className="p-1 rounded disabled:opacity-25 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{ color: "var(--text-muted)" }}
                            title="Move entry down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {"pageBreakBefore" in item && isExpanded && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSectionItem(sec.id, item.id, (prev) => ({
                                ...prev,
                                pageBreakBefore: !(
                                  "pageBreakBefore" in prev &&
                                  prev.pageBreakBefore
                                ),
                              }))
                            }
                            className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              color: item.pageBreakBefore
                                ? "var(--accent)"
                                : "var(--text-muted)",
                            }}
                            title="Force page break before this item"
                          >
                            <Scissors className="w-3.5 h-3.5" />
                          </button>
                        )}

                        {sec.kind === "custom" && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSectionItem(sec.id, item.id, (prev) => ({
                                ...prev,
                                starred: !(
                                  "starred" in prev && prev.starred
                                ),
                              }))
                            }
                            className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              color:
                                "starred" in item && item.starred
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                            }}
                            title={
                              "starred" in item && item.starred
                                ? "Remove paper accent highlight"
                                : "Highlight item on paper with ★ accent"
                            }
                          >
                            <Star
                              className="w-3.5 h-3.5"
                              fill={
                                "starred" in item && item.starred
                                  ? "currentColor"
                                  : "none"
                              }
                            />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            updateSectionItem(sec.id, item.id, (prev) => ({
                              ...prev,
                              hidden: !prev.hidden,
                            }))
                          }
                          className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            color: item.hidden
                              ? "var(--danger)"
                              : "var(--text-muted)",
                          }}
                          title={item.hidden ? "Show item" : "Hide item"}
                        >
                          {item.hidden ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updateSection(sec.id, (s) => ({
                              ...s,
                              items: s.items.filter((i) => i.id !== item.id),
                            }))
                          }
                          className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                          style={{ color: "var(--text-muted)" }}
                          title="Remove from resume"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setExpandedItemId((cur) =>
                              cur === item.id ? null : item.id,
                            )
                          }
                          className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                          style={{ color: "var(--text-muted)" }}
                          aria-label={
                            isExpanded ? "Collapse entry" : "Expand entry"
                          }
                        >
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Accordion Body */}
                    {isExpanded && (
                      <div
                        className="px-3.5 py-3 border-t"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        {renderEntryCardBody(
                          sec.kind,
                          item,
                          (fn) => updateSectionItem(sec.id, item.id, fn),
                          sec,
                        )}
                      </div>
                    )}
                  </article>
                  {insertPos === "after" && <DossierInsertionLine position="after" />}
                </div>
              );
            })}
            </div>
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // Desktop Details Tab: Slim Section Rail (with cross-col DnD) + Focused Form
  // ============================================================================
  const renderDesktopDetailsTab = () => {
    const focusedSection = resume.sections.find(
      (s) => s.id === selectedDetailId,
    );

    const sectionBuckets: Array<{
      containerId: string;
      label: string;
      items: ResumeSection[];
    }> = twoColumn
      ? [
          {
            containerId: "sections:main",
            label: "Main Column",
            items: resume.sections.filter((s) => s.column !== "side"),
          },
          {
            containerId: "sections:side",
            label: "Sidebar Column",
            items: resume.sections.filter((s) => s.column === "side"),
          },
        ]
      : [
          {
            containerId: "sections:all",
            label: "Sections",
            items: resume.sections,
          },
        ];

    return (
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Slim Section Rail */}
        <aside
          className="w-[164px] xl:w-[176px] shrink-0 border-r flex flex-col min-h-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
            {/* Header & Contact */}
            <button
              type="button"
              onClick={() => {
                setSelectedDetailId("__header__");
                setFocusSectionId("__header__");
              }}
              className="w-full px-2.5 py-1.5 rounded-md text-left text-xs font-medium flex items-center gap-2 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  selectedDetailId === "__header__"
                    ? "var(--accent-soft)"
                    : "transparent",
                color:
                  selectedDetailId === "__header__"
                    ? "var(--accent)"
                    : "var(--text-primary)",
              }}
            >
              <User className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate flex-1">Header</span>
            </button>

            <div
              className="border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            />

            {sectionBuckets.map((bucket) => {
              const bucketDropActive =
                dnd.activeDrag?.item.kind === "section" &&
                dnd.isContainerDropActive(bucket.containerId);
              return (
                <div
                  key={bucket.containerId}
                  ref={(el) => dnd.registerContainerRef(bucket.containerId, el)}
                  className="space-y-0.5 rounded-md p-0.5 transition-colors"
                  style={{
                    backgroundColor: bucketDropActive
                      ? "var(--accent-soft)"
                      : "transparent",
                  }}
                >
                  <div
                    className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider flex items-center justify-between"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span>{bucket.label}</span>
                    {twoColumn && (
                      <span className="tabular-nums">{bucket.items.length}</span>
                    )}
                  </div>

                  {bucket.items.length === 0 && (
                    <div
                      className="px-2 py-2 text-[10px] rounded border border-dashed text-center"
                      style={{
                        borderColor: bucketDropActive
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      Drop section here
                    </div>
                  )}

                  {bucket.items.map((sec) => {
                    const active = selectedDetailId === sec.id;
                    const insertPos = dnd.getItemInsertionPosition(
                      bucket.containerId,
                      sec.id,
                    );
                    const isDragging =
                      dnd.activeDrag?.item.kind === "section" &&
                      dnd.activeDrag.item.id === sec.id;
                    const secMeta: DossierDragItemMeta = {
                      id: sec.id,
                      containerId: bucket.containerId,
                      kind: "section",
                      label: sec.title,
                    };

                    return (
                      <div key={sec.id} className="relative">
                        {insertPos === "before" && <DossierInsertionLine position="before" />}
                        <div
                          ref={(el) =>
                            dnd.registerItemRef(bucket.containerId, sec.id, el)
                          }
                          {...dnd.getCardTouchProps(secMeta)}
                          onClick={() => {
                            setSelectedDetailId(sec.id);
                            setFocusSectionId(sec.id);
                            setFocusItemId(null);
                            setExpandedItemId(sec.items[0]?.id ?? null);
                          }}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setSectionContextMenu({
                              sectionId: sec.id,
                              x: e.clientX,
                              y: e.clientY,
                              panel: "menu",
                            });
                          }}
                          className="group/rail w-full px-1.5 py-1.5 rounded-md text-left text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "transparent",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                            opacity: isDragging ? 0.45 : sec.hidden ? 0.55 : 1,
                          }}
                          title="Right-click for section actions"
                        >
                          <span
                            {...dnd.getGripProps(secMeta)}
                            onClick={(e) => e.stopPropagation()}
                            className="shrink-0 opacity-35 group-hover/rail:opacity-90 cursor-grab touch-none"
                            style={{ color: "var(--text-muted)" }}
                            title="Drag section to reorder or move column"
                          >
                            <GripVertical className="w-3 h-3" />
                          </span>
                          <SectionIconDisplay section={sec} className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate flex-1">{sec.title}</span>
                          {sec.hidden && (
                            <EyeOff
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--danger)", opacity: 0.85 }}
                            />
                          )}
                          <span
                            className="text-[10px] tabular-nums shrink-0"
                            style={{ opacity: 0.7 }}
                          >
                            {sec.items.length}
                          </span>
                        </div>
                        {insertPos === "after" && <DossierInsertionLine position="after" />}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {/* Pinned Add Section Catalog Trigger */}
          <div
            className="p-2 border-t shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={(e) => openAddSectionCatalog(e.currentTarget)}
              className="w-full h-8 px-2 rounded-md border border-dashed text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Section</span>
            </button>
          </div>
        </aside>

        {/* Focused Section Canvas */}
        <div className="flex-1 min-w-0 overflow-y-auto p-4">
          {selectedDetailId === "__header__" || !focusedSection
            ? renderFocusedHeaderEditor()
            : renderFocusedSection(focusedSection)}
        </div>
      </div>
    );
  };

  // ============================================================================
  // Render Format Tab Content
  // ============================================================================
  const renderFormatTab = () => (
    <div className="space-y-4 pb-10">
      {/* Paper Size */}
      <div
        className="rounded-xl border p-3.5 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-xs font-semibold">Paper Size</div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["letter", "US Letter (8.5 × 11 in)"],
              ["a4", "A4 (210 × 297 mm)"],
            ] as const
          ).map(([sz, label]) => (
            <button
              key={sz}
              type="button"
              onClick={() => patchFormat({ paperSize: sz })}
              className="py-2 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{
                backgroundColor:
                  resume.format.paperSize === sz
                    ? "var(--accent)"
                    : "var(--bg-canvas)",
                borderColor:
                  resume.format.paperSize === sz
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  resume.format.paperSize === sz
                    ? "var(--accent-fg)"
                    : "var(--text-primary)",
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Margins */}
      <div
        className="rounded-xl border p-3.5 space-y-3"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-xs font-semibold">Page Margins</div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            ["narrow", "standard", "spacious"] as Exclude<
              ResumeMarginPreset,
              "custom"
            >[]
          ).map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                const vals = MARGIN_PRESETS[preset];
                patchFormat({
                  marginPreset: preset,
                  marginTopMm: vals.top,
                  marginRightMm: vals.right,
                  marginBottomMm: vals.bottom,
                  marginLeftMm: vals.left,
                });
              }}
              className="py-1.5 rounded-lg border text-xs font-medium capitalize cursor-pointer"
              style={{
                backgroundColor:
                  resume.format.marginPreset === preset
                    ? "var(--accent)"
                    : "var(--bg-canvas)",
                borderColor:
                  resume.format.marginPreset === preset
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  resume.format.marginPreset === preset
                    ? "var(--accent-fg)"
                    : "var(--text-primary)",
              }}
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          {(
            [
              ["marginTopMm", "Top"],
              ["marginBottomMm", "Bottom"],
              ["marginLeftMm", "Left"],
              ["marginRightMm", "Right"],
            ] as const
          ).map(([field, label]) => (
            <label key={field} className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <span style={{ color: "var(--text-muted)" }}>{label}</span>
                <span className="tabular-nums font-medium">
                  {resume.format[field]}mm
                </span>
              </div>
              <input
                type="range"
                min={6}
                max={28}
                step={1}
                value={resume.format[field]}
                onChange={(e) =>
                  patchFormat({
                    marginPreset: "custom",
                    [field]: parseInt(e.target.value, 10),
                  })
                }
                className="w-full accent-[var(--accent)]"
              />
            </label>
          ))}
        </div>
      </div>

      {/* One-Click Auto-Fit to 1 Page */}
      <div
        className="rounded-xl border p-3.5 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center justify-between">
          <div>
            <div className="text-xs font-semibold">One-Page Optimizer</div>
            <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
              Currently {pageCount} {pageCount === 1 ? "page" : "pages"}
            </div>
          </div>
          <button
            type="button"
            disabled={autoFitStep !== null || pageCount <= 1}
            onClick={() => setAutoFitStep(0)}
            className="min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {autoFitStep !== null
                ? "Optimizing..."
                : pageCount <= 1
                  ? "Fits 1 Page"
                  : "Auto-Fit to 1 Page"}
            </span>
          </button>
        </div>
      </div>

      {/* Section Page Breaks */}
      <div
        className="rounded-xl border p-3.5 space-y-2"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="text-xs font-semibold">Manual Page Breaks</div>
        <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
          Force a page break before any section below (or per entry inside Details).
        </p>
        <div className="space-y-1.5">
          {resume.sections.map((sec) => (
            <label
              key={sec.id}
              className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border text-xs cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span className="truncate">{sec.title}</span>
              <input
                type="checkbox"
                checked={Boolean(sec.pageBreakBefore)}
                onChange={(e) =>
                  updateSection(sec.id, (s) => ({
                    ...s,
                    pageBreakBefore: e.target.checked,
                  }))
                }
                className="accent-[var(--accent)]"
              />
            </label>
          ))}
        </div>
      </div>
    </div>
  );

  // ============================================================================
  // Render Jobs Hunt Tab Content
  // ============================================================================
  const renderJobsHuntTab = () => {
    const addJobRow = (e: React.FormEvent) => {
      e.preventDefault();
      if (!jobDraft.title.trim() && !jobDraft.company.trim()) return;
      const newJob: ResumeJobApplication = {
        id: dossierUid("job"),
        title: jobDraft.title.trim() || "Role",
        company: jobDraft.company.trim() || "Company",
        createdAt: new Date().toISOString(),
        url: jobDraft.url.trim(),
        status: jobDraft.status,
      };
      onUpdateResume(resume.id, (prev) => ({
        ...prev,
        jobs: [newJob, ...prev.jobs],
      }));
      setJobDraft({ title: "", company: "", url: "", status: "Pending" });
    };

    const updateJobRow = (
      jobId: string,
      patch: Partial<ResumeJobApplication>,
    ) => {
      onUpdateResume(resume.id, (prev) => ({
        ...prev,
        jobs: prev.jobs.map((j) => (j.id === jobId ? { ...j, ...patch } : j)),
      }));
    };

    const deleteJobRow = (jobId: string) => {
      onUpdateResume(resume.id, (prev) => ({
        ...prev,
        jobs: prev.jobs.filter((j) => j.id !== jobId),
      }));
    };

    const statusColor = (status: ResumeJobStatus) => {
      if (status === "Accepted")
        return { bg: "rgba(16, 185, 129, 0.14)", color: "#10b981" };
      if (status === "Applied")
        return { bg: "rgba(59, 130, 246, 0.14)", color: "#3b82f6" };
      return {
        bg: "var(--bg-surface-subtle)",
        color: "var(--text-secondary)",
      };
    };

    return (
      <div className="space-y-3 pb-10">
        <form
          onSubmit={addJobRow}
          className="rounded-xl border p-3 space-y-2"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="text-xs font-semibold">
            Track Job Using This Resume
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <input
              type="text"
              value={jobDraft.title}
              onChange={(e) =>
                setJobDraft((p) => ({ ...p, title: e.target.value }))
              }
              placeholder="Job Title"
              className="px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <input
              type="text"
              value={jobDraft.company}
              onChange={(e) =>
                setJobDraft((p) => ({ ...p, company: e.target.value }))
              }
              placeholder="Company"
              className="px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <input
              type="text"
              value={jobDraft.url}
              onChange={(e) =>
                setJobDraft((p) => ({ ...p, url: e.target.value }))
              }
              placeholder="Posting URL (https://...)"
              className="px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{ borderColor: "var(--border-subtle)" }}
            />
            <div className="flex items-center gap-2">
              <select
                value={jobDraft.status}
                onChange={(e) =>
                  setJobDraft((p) => ({
                    ...p,
                    status: e.target.value as ResumeJobStatus,
                  }))
                }
                className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <option value="Pending">Pending</option>
                <option value="Applied">Applied</option>
                <option value="Accepted">Accepted</option>
              </select>
              <button
                type="submit"
                className="min-h-[32px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          </div>
        </form>

        <div
          className="rounded-xl border overflow-x-auto"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <th className="py-2 px-2.5 font-medium">Title</th>
                <th className="py-2 px-2.5 font-medium">Company</th>
                <th className="py-2 px-2.5 font-medium whitespace-nowrap">
                  Created
                </th>
                <th className="py-2 px-2.5 font-medium">URL</th>
                <th className="py-2 px-2.5 font-medium">Status</th>
                <th className="py-2 px-2 w-8" />
              </tr>
            </thead>
            <tbody>
              {resume.jobs.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    No job applications tracked for this resume yet.
                  </td>
                </tr>
              )}
              {resume.jobs.map((job) => {
                const stStyle = statusColor(job.status);
                const safeHref = normalizeSafeUrl(job.url);
                return (
                  <tr
                    key={job.id}
                    className="border-b last:border-b-0"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <td className="py-1.5 px-2 min-w-[130px]">
                      <input
                        type="text"
                        value={job.title}
                        onChange={(e) =>
                          updateJobRow(job.id, { title: e.target.value })
                        }
                        className="w-full bg-transparent text-xs font-medium focus:outline-none"
                      />
                    </td>
                    <td className="py-1.5 px-2 min-w-[100px]">
                      <input
                        type="text"
                        value={job.company}
                        onChange={(e) =>
                          updateJobRow(job.id, { company: e.target.value })
                        }
                        className="w-full bg-transparent text-xs focus:outline-none"
                      />
                    </td>
                    <td
                      className="py-1.5 px-2 text-[11px] tabular-nums whitespace-nowrap"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {new Date(job.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </td>
                    <td className="py-1.5 px-2 min-w-[120px]">
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          value={job.url}
                          onChange={(e) =>
                            updateJobRow(job.id, { url: e.target.value })
                          }
                          placeholder="URL"
                          className="w-full bg-transparent text-[11px] focus:outline-none truncate"
                          style={{ color: "var(--text-secondary)" }}
                        />
                        {safeHref && (
                          <a
                            href={safeHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-0.5 shrink-0 hover:opacity-75"
                            style={{ color: "var(--accent)" }}
                            title="Open posting"
                          >
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="py-1.5 px-2">
                      <select
                        value={job.status}
                        onChange={(e) =>
                          updateJobRow(job.id, {
                            status: e.target.value as ResumeJobStatus,
                          })
                        }
                        className="px-2 py-1 rounded text-[11px] font-medium cursor-pointer focus:outline-none"
                        style={{
                          backgroundColor: stStyle.bg,
                          color: stStyle.color,
                        }}
                      >
                        <option value="Pending">Pending</option>
                        <option value="Applied">Applied</option>
                        <option value="Accepted">Accepted</option>
                      </select>
                    </td>
                    <td className="py-1.5 px-1.5 text-right">
                      <button
                        type="button"
                        onClick={() => deleteJobRow(job.id)}
                        className="p-1 rounded hover:opacity-80 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        aria-label="Delete job row"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  // Preview Toolbar (shared between Desktop Right Pane and Mobile Fullscreen Preview)
  const renderPreviewToolbar = () => (
    <div
      className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
      }}
    >
      {/* Page navigation chevrons */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={currentPage <= 1}
          onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
          className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer disabled:opacity-35"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
          aria-label="Previous page"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-xs font-medium tabular-nums px-1.5">
          Page {Math.min(currentPage, pageCount)} of {pageCount}
        </span>
        <button
          type="button"
          disabled={currentPage >= pageCount}
          onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
          className="h-7 w-7 rounded-md border flex items-center justify-center cursor-pointer disabled:opacity-35"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
          aria-label="Next page"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Zoom + Guides */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <div
          className="inline-flex items-center rounded-lg border p-0.5"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => handleStepZoom("out")}
            className="h-6 w-6 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-secondary)" }}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span
            className="px-1.5 text-[11px] font-medium tabular-nums select-none"
            style={{ color: "var(--text-muted)" }}
            title="Scroll wheel, pinch, Space+drag or middle-click to pan"
          >
            {Math.round(liveScale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => handleStepZoom("in")}
            className="h-6 w-6 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-secondary)" }}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          className="inline-flex rounded-lg border p-0.5"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              ["fit", "Page Fit"],
              ["0.75", "75%"],
              ["1", "100%"],
              ["1.25", "125%"],
            ] as [ResumeZoomMode, string][]
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              onClick={() => handleSelectZoomPreset(mode)}
              className="px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
              style={{
                backgroundColor:
                  zoomMode === mode ? "var(--accent)" : "transparent",
                color:
                  zoomMode === mode
                    ? "var(--accent-fg)"
                    : "var(--text-secondary)",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowGuides((v) => !v)}
          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: showGuides ? "var(--accent)" : "var(--bg-canvas)",
            borderColor: showGuides
              ? "var(--accent)"
              : "var(--border-subtle)",
            color: showGuides ? "var(--accent-fg)" : "var(--text-secondary)",
          }}
          title="Toggle margin & column guides"
        >
          <Ruler className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Guides</span>
        </button>
      </div>
    </div>
  );

  const selectedMobileSection = resume.sections.find(
    (s) => s.id === mobileTab,
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Compact Notes-style Top Bar */}
      <header
        className="h-13 px-3 lg:px-5 border-b flex items-center justify-between gap-2.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="h-8 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            aria-label="Back to Resumes"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Resumes</span>
          </button>

          <div className="min-w-0 flex-1 flex items-center gap-1.5">
            <input
              type="text"
              value={resume.title}
              onChange={(e) =>
                onUpdateResume(resume.id, { title: e.target.value })
              }
              placeholder="Resume Title"
              className="bg-transparent text-sm font-semibold focus:outline-none truncate min-w-[100px] max-w-[260px]"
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
                onUpdateResume(resume.id, { targetRole: e.target.value })
              }
              placeholder="Target Role..."
              className="hidden sm:block bg-transparent text-xs focus:outline-none truncate flex-1 min-w-[90px]"
              style={{ color: "var(--text-muted)" }}
            />
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <DossierToolbarBtn onClick={() => onDuplicateResume(resume.id)}>
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Duplicate</span>
          </DossierToolbarBtn>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="h-8 px-3 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {exportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setExportMenuOpen(false)}
                />
                <div
                  className="absolute right-0 top-full mt-1.5 z-40 w-48 rounded-lg border p-1 shadow-xl space-y-0.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="w-full text-left px-2.5 py-2 rounded-md text-xs inline-flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / Save as PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="w-full text-left px-2.5 py-2 rounded-md text-xs inline-flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Markdown</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="w-full text-left px-2.5 py-2 rounded-md text-xs inline-flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Download .md</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Desktop 2-Pane Split (>= 1024px) */}
      <div className="hidden lg:flex flex-1 min-h-0 overflow-hidden">
        {/* Left Pane */}
        <section
          className="w-[50%] xl:w-[48%] min-w-[460px] max-w-[740px] border-r flex flex-col min-h-0 overflow-hidden"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Top Underline Tab Strip: Details | Display | Templates | Format | Jobs Hunt */}
          <div
            className="px-4 h-10 border-b flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                ["details", "Details"],
                ["display", "Display"],
                ["templates", "Templates"],
                ["format", "Format"],
                ["jobs", `Jobs Hunt (${resume.jobs.length})`],
              ] as [DesktopLeftTab, string][]
            ).map(([tabId, label]) => {
              const active = desktopTab === tabId;
              return (
                <button
                  key={tabId}
                  type="button"
                  onClick={() => setDesktopTab(tabId)}
                  className="h-full px-3 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  style={{
                    borderColor: active ? "var(--accent)" : "transparent",
                    color: active ? "var(--text-primary)" : "var(--text-muted)",
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {desktopTab === "details" ? (
            renderDesktopDetailsTab()
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto p-4">
              {desktopTab === "display" && (
                <ResumeDisplayTab
                  display={resume.display}
                  onPatchDisplay={patchDisplay}
                />
              )}
              {desktopTab === "templates" && (
                <ResumeTemplatesTab
                  display={resume.display}
                  onSelectTemplate={handleSelectTemplateLayoutOnly}
                  onResetTemplateDefaults={handleResetTemplateDefaults}
                />
              )}
              {desktopTab === "format" && renderFormatTab()}
              {desktopTab === "jobs" && renderJobsHuntTab()}
            </div>
          )}
        </section>

        {/* Right Pane: Live Paged Preview with Interactive Pan & Zoom */}
        <section
          className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden"
          style={{ backgroundColor: "var(--bg-surface-subtle)" }}
        >
          {renderPreviewToolbar()}
          <ResumePanZoomViewport
            ref={desktopPanZoomRef}
            fitOnInit={true}
            paddingClassName="p-8"
            onScaleChange={handleCanvasScaleChange}
          >
            <ResumePaperCanvas
              resume={resume}
              currentPage={currentPage}
              fixedScale={1}
              showGuides={showGuides}
              interactive={true}
              activeFocusSectionId={focusSectionId}
              activeFocusItemId={focusItemId}
              onPageCountChange={setPageCount}
              onFocusBlock={handleFocusBlock}
            />
          </ResumePanZoomViewport>
        </section>
      </div>

      {/* Mobile 1-Pane Cockpit (< 1024px) with Sticky Bottom Edit | Preview Toggle */}
      <div className="flex lg:hidden flex-1 min-h-0 flex-col overflow-hidden relative">
        {mobileViewMode === "edit" ? (
          <>
            {/* Horizontal scrollable underline strip: Header + Sections + Templates + Display + Format + Jobs */}
            <div
              className="px-3 h-10 border-b flex items-center gap-1 overflow-x-auto no-scrollbar shrink-0"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => setMobileTab("__header__")}
                className="h-full px-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                style={{
                  borderColor:
                    mobileTab === "__header__" ? "var(--accent)" : "transparent",
                  color:
                    mobileTab === "__header__"
                      ? "var(--text-primary)"
                      : "var(--text-muted)",
                }}
              >
                Header
              </button>

              {resume.sections.map((sec) => (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    setMobileTab(sec.id);
                    setExpandedItemId(sec.items[0]?.id ?? null);
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setSectionContextMenu({
                      sectionId: sec.id,
                      x: e.clientX,
                      y: e.clientY,
                      panel: "menu",
                    });
                  }}
                  className="h-full px-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors inline-flex items-center gap-1.5"
                  style={{
                    borderColor:
                      mobileTab === sec.id ? "var(--accent)" : "transparent",
                    color:
                      mobileTab === sec.id
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                    opacity: sec.hidden ? 0.55 : 1,
                  }}
                >
                  <SectionIconDisplay section={sec} className="w-3 h-3 shrink-0" />
                  <span>{sec.title}</span>
                </button>
              ))}

              <button
                type="button"
                onClick={(e) => openAddSectionCatalog(e.currentTarget)}
                className="h-6 px-2 mx-1 rounded-md border border-dashed text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--accent)",
                }}
              >
                <Plus className="w-3 h-3" />
                <span>Section</span>
              </button>

              {(
                [
                  ["templates", "Templates"],
                  ["display", "Display"],
                  ["format", "Format"],
                  ["jobs", "Jobs Hunt"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMobileTab(id)}
                  className="h-full px-2.5 text-xs font-medium border-b-2 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    borderColor:
                      mobileTab === id ? "var(--accent)" : "transparent",
                    color:
                      mobileTab === id
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Mobile Editor Canvas */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3.5 pb-6">
              {mobileTab === "__header__" && renderFocusedHeaderEditor()}
              {selectedMobileSection &&
                renderFocusedSection(selectedMobileSection)}
              {mobileTab === "templates" && (
                <ResumeTemplatesTab
                  display={resume.display}
                  onSelectTemplate={handleSelectTemplateLayoutOnly}
                  onResetTemplateDefaults={handleResetTemplateDefaults}
                />
              )}
              {mobileTab === "display" && (
                <ResumeDisplayTab
                  display={resume.display}
                  onPatchDisplay={patchDisplay}
                />
              )}
              {mobileTab === "format" && renderFormatTab()}
              {mobileTab === "jobs" && renderJobsHuntTab()}
            </div>
          </>
        ) : (
          <div
            className="flex-1 min-h-0 flex flex-col overflow-hidden"
            style={{ backgroundColor: "var(--bg-surface-subtle)" }}
          >
            {renderPreviewToolbar()}
            <ResumePanZoomViewport
              ref={mobilePanZoomRef}
              fitOnInit={true}
              paddingClassName="p-4"
              onScaleChange={handleCanvasScaleChange}
            >
              <ResumePaperCanvas
                resume={resume}
                currentPage={currentPage}
                fixedScale={1}
                showGuides={showGuides}
                interactive={true}
                activeFocusSectionId={focusSectionId}
                activeFocusItemId={focusItemId}
                onPageCountChange={setPageCount}
                onFocusBlock={handleFocusBlock}
              />
            </ResumePanZoomViewport>
          </div>
        )}

        {/* Sticky Bottom Edit | Preview Toggle Bar */}
        <div
          className="kanso-hide-on-keyboard shrink-0 border-t px-3 py-2 flex items-center justify-between gap-2 pb-safe"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="inline-flex rounded-md border p-0.5"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => setMobileViewMode("edit")}
              className="min-h-[38px] px-3.5 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  mobileViewMode === "edit"
                    ? "var(--bg-surface)"
                    : "transparent",
                color:
                  mobileViewMode === "edit"
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={() => setMobileViewMode("preview")}
              className="min-h-[38px] px-3.5 rounded text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  mobileViewMode === "preview"
                    ? "var(--bg-surface)"
                    : "transparent",
                color:
                  mobileViewMode === "preview"
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Preview</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handlePrintPdf}
            className="min-h-[38px] px-3.5 rounded-md text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Anchored Searchable Popover (Desktop) / Bottom Sheet (Mobile) Bio Slot Picker */}
      <BioSlotPicker
        open={slotPickerTarget !== null}
        target={slotPickerTarget}
        anchorRect={slotPickerAnchorRect}
        bio={bio}
        alreadySlottedIds={pickerSlottedIds}
        onClose={() => {
          setSlotPickerTarget(null);
          setSlotPickerSectionId(null);
          setSlotPickerAnchorRect(null);
        }}
        onSelectHeader={(hdr: BioHeaderProfile) => {
          updateHeaderData((prev) => slotHeaderFromBio(hdr, false, prev));
          onToast("Header slotted from Bio", "success");
        }}
        onSlotSummary={(sum: BioSummaryItem) => {
          if (!slotPickerSectionId) return;
          const slotted = slotSummaryFromBio(sum, false);
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [...s.items, slotted],
          }));
          setExpandedItemId(slotted.id);
        }}
        onSlotTimeline={(tl: BioTimelineEntry) => {
          if (!slotPickerSectionId) return;
          const slotted = slotTimelineFromBio(tl, false);
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [...s.items, slotted],
          }));
          setExpandedItemId(slotted.id);
        }}
        onSlotProject={(proj: BioProjectItem) => {
          if (!slotPickerSectionId) return;
          const slotted = slotProjectFromBio(proj, false);
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [...s.items, slotted],
          }));
          setExpandedItemId(slotted.id);
        }}
        onToggleSkill={(tok: BioSkillToken, grp: BioSkillGroup) => {
          if (!slotPickerSectionId) return;
          updateSection(slotPickerSectionId, (s) => {
            const existing = (s.items as ResumeSkillItem[]).find(
              (it) => it.bioSourceId === tok.id,
            );
            if (existing) {
              return {
                ...s,
                items: s.items.filter((it) => it.id !== existing.id),
              };
            }
            const prevOrder = s.skillsConfig?.categoryOrder ?? [];
            const nextOrder = prevOrder.some(
              (c) => c.toLowerCase() === grp.category.toLowerCase(),
            )
              ? prevOrder
              : [...prevOrder, grp.category];
            const slotted = slotSkillFromBio(tok, grp, false);
            slotted.level = 4;
            return {
              ...s,
              skillsConfig: {
                ...(s.skillsConfig ?? {}),
                categoryOrder: nextOrder,
              },
              items: [...s.items, slotted],
            };
          });
        }}
        onSlotSkillGroup={(grp: BioSkillGroup) => {
          if (!slotPickerSectionId) return;
          updateSection(slotPickerSectionId, (s) => {
            const existingBioIds = new Set(
              (s.items as ResumeSkillItem[])
                .map((it) => it.bioSourceId)
                .filter(Boolean),
            );
            const toAdd = grp.skills
              .filter((tok) => !existingBioIds.has(tok.id))
              .map((tok) => {
                const slotted = slotSkillFromBio(tok, grp, false);
                slotted.level = 4;
                return slotted;
              });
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
              items: [...s.items, ...toAdd],
            };
          });
          onToast(`Slotted "${grp.category}" skills`, "success");
        }}
        onSlotSkillGroups={(groups: BioSkillGroup[]) => {
          if (!slotPickerSectionId || groups.length === 0) return;
          let addedSkillsCount = 0;
          let addedCatCount = 0;
          updateSection(slotPickerSectionId, (s) => {
            const existingBioIds = new Set(
              (s.items as ResumeSkillItem[])
                .map((it) => it.bioSourceId)
                .filter(Boolean),
            );
            const nextOrder = [...(s.skillsConfig?.categoryOrder ?? [])];
            const toAdd: ResumeSkillItem[] = [];
            for (const grp of groups) {
              const catAdd = grp.skills
                .filter((tok) => !existingBioIds.has(tok.id))
                .map((tok) => {
                  existingBioIds.add(tok.id);
                  const slotted = slotSkillFromBio(tok, grp, false);
                  slotted.level = 4;
                  return slotted;
                });
              if (catAdd.length > 0) {
                addedCatCount += 1;
                addedSkillsCount += catAdd.length;
                toAdd.push(...catAdd);
              }
              if (
                !nextOrder.some(
                  (c) => c.toLowerCase() === grp.category.toLowerCase(),
                )
              ) {
                nextOrder.push(grp.category);
              }
            }
            if (toAdd.length === 0) return s;
            return {
              ...s,
              skillsConfig: {
                ...(s.skillsConfig ?? {}),
                categoryOrder: nextOrder,
              },
              items: [...s.items, ...toAdd],
            };
          });
          if (addedSkillsCount > 0) {
            onToast(
              `Slotted ${addedSkillsCount} skills across ${addedCatCount} categories`,
              "success",
            );
          }
        }}
        onUnslotSkillGroup={(grp: BioSkillGroup) => {
          if (!slotPickerSectionId) return;
          const bioIds = new Set(grp.skills.map((t) => t.id));
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: s.items.filter((raw) => {
              const sk = raw as ResumeSkillItem;
              return !(
                (sk.bioSourceId && bioIds.has(sk.bioSourceId)) ||
                sk.bioGroupId === grp.id
              );
            }),
          }));
          onToast(`Removed "${grp.category}" skills`, "neutral");
        }}
        onAddCustomSkill={(name, category) => {
          if (!slotPickerSectionId) return;
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [
              ...s.items,
              {
                id: dossierUid("rit"),
                linkWithBio: false,
                name,
                category: category || "General",
              } as ResumeSkillItem,
            ],
          }));
        }}
        onSlotCustom={(
          cSec: BioCustomSection,
          item: Parameters<typeof slotCustomEntryFromBio>[1],
        ) => {
          if (!slotPickerSectionId) return;
          const slotted = slotCustomEntryFromBio(cSec, item, false);
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [...s.items, slotted],
          }));
          setExpandedItemId(slotted.id);
        }}
      />

      <AddSectionPopover
        open={addingSectionOpen}
        anchorRect={addSectionAnchorRect}
        twoColumn={twoColumn}
        onClose={() => setAddingSectionOpen(false)}
        onSelectPreset={handleSelectSectionPreset}
        onSelectCoreSection={handleSelectCoreSection}
        onCreateBlankCustom={handleCreateBlankCustom}
      />

      {sectionContextMenu &&
        typeof document !== "undefined" &&
        (() => {
          const targetSec = resume.sections.find(
            (s) => s.id === sectionContextMenu.sectionId,
          );
          if (!targetSec) return null;
          const isIconPanel = sectionContextMenu.panel === "icon";
          const menuWidth = isIconPanel ? 316 : 228;
          const menuHeight = isIconPanel ? 365 : twoColumn ? 236 : 196;
          const safeX =
            typeof window !== "undefined"
              ? Math.min(
                  Math.max(12, sectionContextMenu.x),
                  window.innerWidth - menuWidth - 12,
                )
              : sectionContextMenu.x;
          const safeY =
            typeof window !== "undefined"
              ? Math.min(
                  Math.max(12, sectionContextMenu.y),
                  window.innerHeight - menuHeight - 12,
                )
              : sectionContextMenu.y;
          const itemBtnCls =
            "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs font-medium text-left transition-colors hover:bg-[var(--bg-surface-subtle)] cursor-pointer";

          return createPortal(
            <div
              ref={sectionMenuRef}
              role="menu"
              aria-label={`Actions for ${targetSec.title}`}
              onContextMenu={(e) => e.preventDefault()}
              className="fixed z-[95] rounded-xl border p-1.5"
              style={{
                top: `${safeY}px`,
                left: `${safeX}px`,
                width: `${menuWidth}px`,
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              {isIconPanel ? (
                <div className="p-1.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSectionContextMenu((cur) =>
                          cur ? { ...cur, panel: "menu" } : null,
                        )
                      }
                      className="h-6 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Back</span>
                    </button>
                    <span
                      className="text-[11px] font-semibold truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Icon · {targetSec.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => setSectionContextMenu(null)}
                      aria-label="Close icon picker"
                      className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <IconPicker
                    value={targetSec.icon}
                    allowClear
                    clearLabel="Default"
                    compact
                    autoFocusSearch
                    maxGridHeightClass="max-h-[196px]"
                    onChange={(iconKey) => {
                      updateSection(targetSec.id, (s) => ({
                        ...s,
                        icon: iconKey,
                      }));
                      setSectionContextMenu(null);
                    }}
                    onClear={() => {
                      updateSection(targetSec.id, (s) => ({
                        ...s,
                        icon: undefined,
                      }));
                      setSectionContextMenu(null);
                    }}
                  />
                </div>
              ) : (
                <div className="space-y-0.5">
                  <div
                    className="px-2.5 py-1.5 text-[11px] font-semibold flex items-center gap-1.5 border-b mb-1"
                    style={{
                      color: "var(--text-muted)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <SectionIconDisplay
                      section={targetSec}
                      className="w-3.5 h-3.5 shrink-0"
                    />
                    <span className="truncate flex-1">{targetSec.title}</span>
                    {targetSec.hidden && (
                      <span
                        className="text-[10px] font-medium"
                        style={{ color: "var(--danger)" }}
                      >
                        Hidden
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleDuplicateSection(targetSec);
                      setSectionContextMenu(null);
                    }}
                    className={itemBtnCls}
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Copy
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--text-secondary)" }}
                    />
                    <span>Duplicate Section</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      const nextHidden = !targetSec.hidden;
                      updateSection(targetSec.id, (s) => ({
                        ...s,
                        hidden: nextHidden,
                      }));
                      onToast(
                        nextHidden
                          ? `Hidden "${targetSec.title}" from paper`
                          : `Shown "${targetSec.title}" on paper`,
                        "neutral",
                      );
                      setSectionContextMenu(null);
                    }}
                    className={itemBtnCls}
                    style={{ color: "var(--text-primary)" }}
                  >
                    {targetSec.hidden ? (
                      <Eye
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    ) : (
                      <EyeOff
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--text-secondary)" }}
                      />
                    )}
                    <span>
                      {targetSec.hidden ? "Unhide Section" : "Hide Section"}
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() =>
                      setSectionContextMenu((cur) =>
                        cur ? { ...cur, panel: "icon" } : null,
                      )
                    }
                    className={itemBtnCls}
                    style={{ color: "var(--text-primary)" }}
                  >
                    <Smile
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--text-secondary)" }}
                    />
                    <span className="flex-1">Change Icon</span>
                    <ChevronRight
                      className="w-3.5 h-3.5 shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    />
                  </button>

                  {twoColumn && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        const nextCol =
                          targetSec.column === "side" ? "main" : "side";
                        updateSection(targetSec.id, (s) => ({
                          ...s,
                          column: nextCol,
                        }));
                        setSectionContextMenu(null);
                      }}
                      className={itemBtnCls}
                      style={{ color: "var(--text-primary)" }}
                    >
                      <ArrowRightLeft
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--text-secondary)" }}
                      />
                      <span>
                        {targetSec.column === "side"
                          ? "Move to Main Column"
                          : "Move to Side Column"}
                      </span>
                    </button>
                  )}

                  <div
                    className="my-1 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      handleDeleteSection(targetSec);
                      setSectionContextMenu(null);
                    }}
                    className={itemBtnCls}
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete Section</span>
                  </button>
                </div>
              )}
            </div>,
            document.body,
          );
        })()}

      <DossierDragFloatingPill activeDrag={dnd.activeDrag} />
    </div>
  );
};
