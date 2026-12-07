import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowDown,
  ArrowLeft,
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
  Maximize2,
  Phone,
  Plus,
  Printer,
  Ruler,
  Scissors,
  Sparkles,
  Trash2,
  Unlink,
  User,
  Wrench,
  X,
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
  saveManualResumeItemToBio,
  slotCustomEntryFromBio,
  slotHeaderFromBio,
  slotProjectFromBio,
  slotSkillFromBio,
  slotSummaryFromBio,
  slotTimelineFromBio,
  syncResumeItemBackToBio,
  type TemplateMeta,
} from "../../lib/dossierUtils";
import { resumeToMarkdown, triggerDownloadText } from "../../lib/dossierExport";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { BioSlotPicker, type BioSlotTarget } from "./BioSlotPicker";
import {
  ResumePaperCanvas,
  type ResumeFocusTarget,
  type ResumeZoomMode,
} from "./ResumePaperCanvas";
import { ResumeTemplatesTab } from "./ResumeTemplatesTab";
import { ResumeDisplayTab } from "./ResumeDisplayTab";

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

/**
 * Clean icon-chip status for Linked / Local sync state, or Save to Bio for manual items.
 */
const BioSyncStatusChip: React.FC<{
  hasBioSource: boolean;
  linked: boolean;
  onToggleLink: () => void;
  onSaveToBio: () => void;
}> = ({ hasBioSource, linked, onToggleLink, onSaveToBio }) => {
  if (hasBioSource) {
    return (
      <button
        type="button"
        onClick={onToggleLink}
        className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0"
        style={{
          backgroundColor: linked
            ? "var(--accent-soft)"
            : "var(--bg-surface)",
          borderColor: linked ? "var(--accent)" : "var(--border-subtle)",
          color: linked ? "var(--accent)" : "var(--text-muted)",
        }}
        title={
          linked
            ? "2-way sync with Bio is active — click to switch to Local only"
            : "Local resume copy — click to enable 2-way Bio sync"
        }
      >
        {linked ? (
          <Link2 className="w-3 h-3 shrink-0" />
        ) : (
          <Unlink className="w-3 h-3 shrink-0" />
        )}
        <span>{linked ? "Linked" : "Local"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onSaveToBio}
      className="h-6 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors whitespace-nowrap shrink-0 hover:opacity-85"
      style={{
        backgroundColor: "var(--bg-surface)",
        borderColor: "var(--border-subtle)",
        color: "var(--text-secondary)",
      }}
      title="Save this manual entry into Bio View"
    >
      <Plus className="w-3 h-3 shrink-0" />
      <span>Save to Bio</span>
    </button>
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
  // Mobile tab can be "__header__", a section.id, or "templates" | "display" | "format" | "jobs"
  const [mobileTab, setMobileTab] = useState<string>("__header__");
  const [mobilePreviewOpen, setMobilePreviewOpen] = useState(false);

  const [slotPickerTarget, setSlotPickerTarget] =
    useState<BioSlotTarget | null>(null);
  const [slotPickerSectionId, setSlotPickerSectionId] = useState<string | null>(
    null,
  );

  const [currentPage, setCurrentPage] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [zoomMode, setZoomMode] = useState<ResumeZoomMode>("fit");
  const [showGuides, setShowGuides] = useState(false);

  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [focusSectionId, setFocusSectionId] = useState<string | null>(null);
  const [focusItemId, setFocusItemId] = useState<string | null>(null);
  const itemElementRefs = useRef<Record<string, HTMLElement | null>>({});

  // Section rail drag-and-drop state
  const [dragSectionId, setDragSectionId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(
    null,
  );

  // Per-item & bullet drag-and-drop states
  const [dragEntry, setDragEntry] = useState<{
    sectionId: string;
    itemId: string;
  } | null>(null);
  const [dragBullet, setDragBullet] = useState<{
    itemId: string;
    bulletId: string;
  } | null>(null);

  // Add custom section inline composer
  const [addingSectionOpen, setAddingSectionOpen] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [newSectionStructure, setNewSectionStructure] =
    useState<BioCustomStructure>("entries");

  // Auto-fit to 1 page progressive runner
  const [autoFitStep, setAutoFitStep] = useState<number | null>(null);

  // Skills live Bio autocomplete state (per skills section)
  const [skillInputBySec, setSkillInputBySec] = useState<
    Record<string, string>
  >({});

  // Jobs Hunt inline draft row
  const [jobDraft, setJobDraft] = useState<{
    title: string;
    company: string;
    url: string;
    status: ResumeJobStatus;
  }>({ title: "", company: "", url: "", status: "Pending" });

  useBackHandler(mobilePreviewOpen, BACK_PRIORITY.MODAL, () =>
    setMobilePreviewOpen(false),
  );
  useBackHandler(
    !mobilePreviewOpen && slotPickerTarget === null,
    BACK_PRIORITY.SUBSCREEN,
    onBack,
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
      created = {
        id: dossierUid("rit"),
        linkWithBio: false,
        structure,
        title: structure === "entries" ? "New Entry" : undefined,
        subtitle: structure === "entries" ? "" : undefined,
        dates: structure === "entries" ? "" : undefined,
        bullets:
          structure === "entries"
            ? [{ id: dossierUid("rb"), text: "" }]
            : undefined,
        groupName: structure === "tags" ? "Group" : undefined,
        tagNames: structure === "tags" ? [] : undefined,
        heading: structure === "prose" ? "Heading" : undefined,
        body: structure === "prose" ? "" : undefined,
        label: structure === "kv" ? "Label" : undefined,
        value: structure === "kv" ? "Value" : undefined,
      };
    }

    updateSection(section.id, (s) => ({
      ...s,
      items: [...s.items, created],
    }));
  };

  // Drag-and-drop section reordering in rail
  const handleDropSectionInRail = (targetSectionId: string) => {
    if (!dragSectionId || dragSectionId === targetSectionId) return;
    onUpdateResume(resume.id, (prev) => {
      const fromIdx = prev.sections.findIndex((s) => s.id === dragSectionId);
      const toIdx = prev.sections.findIndex((s) => s.id === targetSectionId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      return {
        ...prev,
        sections: moveArrayItem(prev.sections, fromIdx, toIdx),
      };
    });
    setDragSectionId(null);
    setDragOverSectionId(null);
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
            onClick={() => {
              setSlotPickerSectionId(null);
              setSlotPickerTarget({ kind: "header" });
            }}
            className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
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
  // Upgraded Reorderable Bullet List Editor
  // ============================================================================
  const renderEditableBullets = (
    itemId: string,
    bullets: ResumeBulletItem[],
    onUpdateBullets: (next: ResumeBulletItem[]) => void,
    placeholderPrefix = "Impact bullet",
  ) => (
    <div
      className="space-y-1.5 pt-2 border-t"
      style={{ borderColor: "var(--border-subtle)" }}
    >
      {bullets.map((b, bIdx) => (
        <div
          key={b.id}
          draggable
          onDragStart={() => setDragBullet({ itemId, bulletId: b.id })}
          onDragOver={(e) => {
            if (dragBullet?.itemId === itemId) e.preventDefault();
          }}
          onDrop={() => {
            if (!dragBullet || dragBullet.itemId !== itemId) return;
            const fromIdx = bullets.findIndex(
              (x) => x.id === dragBullet.bulletId,
            );
            const toIdx = bullets.findIndex((x) => x.id === b.id);
            onUpdateBullets(moveArrayItem(bullets, fromIdx, toIdx));
            setDragBullet(null);
          }}
          className="group/bul flex items-start gap-1 rounded-md px-1 -mx-1 py-0.5 hover:bg-[var(--bg-canvas)] transition-colors"
        >
          <GripVertical
            className="w-3 h-3 mt-1.5 shrink-0 cursor-grab opacity-40 group-hover/bul:opacity-90 transition-opacity"
            style={{ color: "var(--text-muted)" }}
          />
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
            style={{ color: b.hidden ? "var(--danger)" : "var(--text-muted)" }}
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
                bullets.map((bul) => (bul.id === b.id ? { ...bul, text } : bul)),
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
      ))}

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

  // ============================================================================
  // Borderless Auto-Sizing Entry Cards with Header Band (Bio View style)
  // ============================================================================
  const renderEntryCardBody = (
    kind: ResumeSectionKind,
    item: ResumeSectionItem,
    commit: (fn: (prev: ResumeSectionItem) => ResumeSectionItem) => void,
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

    // Custom item
    const c = item as ResumeCustomItem;
    if (c.structure === "entries") {
      return (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            <input
              type="text"
              value={c.title ?? ""}
              onChange={(ev) =>
                commit((p) => ({ ...p, title: ev.target.value }))
              }
              placeholder="Title"
              className="text-xs font-semibold bg-transparent focus:outline-none rounded-md px-2 -mx-1 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
            />
            <input
              type="text"
              value={c.subtitle ?? ""}
              onChange={(ev) =>
                commit((p) => ({ ...p, subtitle: ev.target.value }))
              }
              placeholder="Subtitle"
              className="text-xs bg-transparent focus:outline-none rounded-md px-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
              style={{ color: "var(--text-secondary)" }}
            />
            <input
              type="text"
              value={c.dates ?? ""}
              onChange={(ev) =>
                commit((p) => ({ ...p, dates: ev.target.value }))
              }
              placeholder="Dates"
              className="text-xs bg-transparent focus:outline-none rounded-md px-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)] tabular-nums"
              style={{ color: "var(--text-muted)" }}
            />
          </div>
          {renderEditableBullets(
            c.id,
            c.bullets ?? [],
            (bullets) => commit((p) => ({ ...p, bullets })),
            "Detail bullet",
          )}
        </div>
      );
    }

    if (c.structure === "tags") {
      return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            type="text"
            value={c.groupName ?? ""}
            onChange={(ev) =>
              commit((p) => ({ ...p, groupName: ev.target.value }))
            }
            placeholder="Group Name"
            className="text-xs font-medium bg-transparent focus:outline-none rounded-md px-2 -mx-1 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
          />
          <input
            type="text"
            value={(c.tagNames ?? []).join(", ")}
            onChange={(ev) =>
              commit((p) => ({
                ...p,
                tagNames: ev.target.value
                  .split(",")
                  .map((t) => t.trim())
                  .filter(Boolean),
              }))
            }
            placeholder="Comma-separated items"
            className="text-xs bg-transparent focus:outline-none rounded-md px-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
          />
        </div>
      );
    }

    if (c.structure === "prose") {
      return (
        <div className="space-y-1.5">
          <input
            type="text"
            value={c.heading ?? ""}
            onChange={(ev) =>
              commit((p) => ({ ...p, heading: ev.target.value }))
            }
            placeholder="Heading"
            className="w-full text-xs font-semibold bg-transparent focus:outline-none rounded-md px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
          />
          <AutoResizeTextarea
            value={c.body ?? ""}
            onChange={(body) => commit((p) => ({ ...p, body }))}
            placeholder="Body copy..."
            className="text-xs leading-relaxed rounded-md px-2 -mx-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
          />
        </div>
      );
    }

    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          type="text"
          value={c.label ?? ""}
          onChange={(ev) => commit((p) => ({ ...p, label: ev.target.value }))}
          placeholder="Label"
          className="text-xs font-medium bg-transparent focus:outline-none rounded-md px-2 -mx-1 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
        />
        <input
          type="text"
          value={c.value ?? ""}
          onChange={(ev) => commit((p) => ({ ...p, value: ev.target.value }))}
          placeholder="Value"
          className="text-xs bg-transparent focus:outline-none rounded-md px-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
        />
        <input
          type="text"
          value={c.detail ?? ""}
          onChange={(ev) => commit((p) => ({ ...p, detail: ev.target.value }))}
          placeholder="Detail (optional)"
          className="text-xs bg-transparent focus:outline-none rounded-md px-2 py-1 hover:bg-[var(--bg-canvas)] focus:bg-[var(--bg-canvas)]"
        />
      </div>
    );
  };

  // ============================================================================
  // Render Focused Resume Section (Shared between Desktop Rail & Mobile Tab)
  // ============================================================================
  const renderFocusedSection = (sec: ResumeSection) => {
    const secIndex = resume.sections.findIndex((s) => s.id === sec.id);

    const headerSummaryTitle = (item: ResumeSectionItem): string => {
      if (sec.kind === "summary") {
        return (item as ResumeSummaryItem).titleTag || "Summary";
      }
      if (sec.kind === "experience" || sec.kind === "education") {
        const e = item as ResumeExperienceItem;
        return e.title || e.organization || "Untitled Entry";
      }
      if (sec.kind === "projects") {
        return (item as ResumeProjectItem).name || "Untitled Project";
      }
      const c = item as ResumeCustomItem;
      return c.title || c.groupName || c.heading || c.label || "Custom Item";
    };

    return (
      <div
        ref={(el) => {
          itemElementRefs.current[sec.id] = el;
        }}
        className="space-y-4 pb-10"
      >
        {/* Top Section Action Header */}
        <div
          className="pb-3 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <input
              type="text"
              value={sec.title}
              onChange={(e) =>
                updateSection(sec.id, (s) => ({ ...s, title: e.target.value }))
              }
              className="min-w-[110px] flex-1 bg-transparent text-sm font-semibold focus:outline-none rounded-md px-2 -mx-2 py-0.5 hover:bg-[var(--bg-surface)] focus:bg-[var(--bg-surface)]"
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
              <button
                type="button"
                onClick={() =>
                  updateSection(sec.id, (s) => ({
                    ...s,
                    column: s.column === "main" ? "side" : "main",
                  }))
                }
                className="h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                title="Switch column (Main / Side)"
              >
                {sec.column === "side" ? "Side Col" : "Main Col"}
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                updateSection(sec.id, (s) => ({ ...s, hidden: !s.hidden }))
              }
              className="h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer"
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
              className="h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-35 hidden lg:flex"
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
              className="h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer disabled:opacity-35 hidden lg:flex"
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
              onClick={() => {
                setSlotPickerSectionId(sec.id);
                setSlotPickerTarget({
                  kind: sec.kind,
                  bioCustomSectionId: sec.bioCustomSectionId,
                });
              }}
              className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Slot Bio</span>
            </button>

            {sec.kind !== "skills" && (
              <button
                type="button"
                onClick={() => addManualItemToSection(sec)}
                className="h-7 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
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
                className="h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer"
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
          <div
            className="rounded-xl border p-3.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <SkillsSectionEditor
              sec={sec}
              skillInput={skillInputBySec[sec.id] ?? ""}
              onSkillInputChange={(val) =>
                setSkillInputBySec((p) => ({ ...p, [sec.id]: val }))
              }
              allBioSkills={allBioSkills}
              onAddManualSkill={(name, category) => {
                const newSk: ResumeSkillItem = {
                  id: dossierUid("rit"),
                  linkWithBio: false,
                  name,
                  category: category || "General",
                };
                updateSection(sec.id, (s) => ({
                  ...s,
                  items: [...s.items, newSk],
                }));
              }}
              onSlotBioSkill={(tok, grp) => {
                const exists = (sec.items as ResumeSkillItem[]).some(
                  (it) => it.bioSourceId === tok.id,
                );
                if (exists) return;
                updateSection(sec.id, (s) => ({
                  ...s,
                  items: [...s.items, slotSkillFromBio(tok, grp, false)],
                }));
              }}
              onRemoveSkill={(itemId) =>
                updateSection(sec.id, (s) => ({
                  ...s,
                  items: s.items.filter((i) => i.id !== itemId),
                }))
              }
              onToggleHideSkill={(itemId) =>
                updateSectionItem(sec.id, itemId, (it) => ({
                  ...it,
                  hidden: !it.hidden,
                }))
              }
              onToggleLinkSkill={(item) => handleToggleItemLink(sec.id, item)}
              onSaveSkillToBio={(item) => handleSaveItemToBio(sec, item)}
            />
          </div>
        ) : (
          <div className="space-y-3">
            {sec.items.length === 0 && (
              <div
                className="py-8 px-4 text-center text-xs rounded-xl border border-dashed space-y-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                <div>Empty section — pull items from your Bio or add manually.</div>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSlotPickerSectionId(sec.id);
                      setSlotPickerTarget({
                        kind: sec.kind,
                        bioCustomSectionId: sec.bioCustomSectionId,
                      });
                    }}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>Slot from Bio</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => addManualItemToSection(sec)}
                    className="px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Blank</span>
                  </button>
                </div>
              </div>
            )}

            {sec.items.map((item, idx) => (
              <article
                key={item.id}
                ref={(el) => {
                  itemElementRefs.current[item.id] = el;
                }}
                draggable
                onDragStart={() =>
                  setDragEntry({ sectionId: sec.id, itemId: item.id })
                }
                onDragOver={(e) => {
                  if (dragEntry?.sectionId === sec.id) e.preventDefault();
                }}
                onDrop={() => {
                  if (!dragEntry || dragEntry.sectionId !== sec.id) return;
                  const fromIdx = sec.items.findIndex(
                    (i) => i.id === dragEntry.itemId,
                  );
                  const toIdx = sec.items.findIndex((i) => i.id === item.id);
                  updateSection(sec.id, (s) => ({
                    ...s,
                    items: moveArrayItem(s.items, fromIdx, toIdx),
                  }));
                  setDragEntry(null);
                }}
                onDragEnd={() => setDragEntry(null)}
                className="group rounded-xl border overflow-hidden transition-shadow hover:shadow-sm"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor:
                    focusItemId === item.id
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  opacity: item.hidden ? 0.58 : 1,
                }}
              >
                {/* Bio-Style Card Header Band */}
                <div
                  className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <GripVertical
                      className="w-3.5 h-3.5 shrink-0 cursor-grab"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <span
                      className="text-xs font-medium truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {headerSummaryTitle(item)}
                    </span>
                    <BioSyncStatusChip
                      hasBioSource={Boolean(
                        "bioSourceId" in item && item.bioSourceId,
                      )}
                      linked={Boolean(item.linkWithBio)}
                      onToggleLink={() => handleToggleItemLink(sec.id, item)}
                      onSaveToBio={() => handleSaveItemToBio(sec, item)}
                    />
                    {item.hidden && (
                      <span
                        className="text-[11px] font-medium shrink-0"
                        style={{ color: "var(--danger)" }}
                      >
                        Hidden
                      </span>
                    )}
                  </div>

                  {/* Hover Move Up/Down + Action Strip */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    <div className="flex items-center gap-0.5 opacity-40 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() =>
                          updateSection(sec.id, (s) => ({
                            ...s,
                            items: moveArrayItem(s.items, idx, idx - 1),
                          }))
                        }
                        className="p-1 rounded disabled:opacity-25 cursor-pointer"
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
                        className="p-1 rounded disabled:opacity-25 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                        title="Move entry down"
                      >
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {"pageBreakBefore" in item && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSectionItem(sec.id, item.id, (prev) => ({
                            ...prev,
                            pageBreakBefore: !(
                              "pageBreakBefore" in prev && prev.pageBreakBefore
                            ),
                          }))
                        }
                        className="p-1 rounded cursor-pointer"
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

                    <button
                      type="button"
                      onClick={() =>
                        updateSectionItem(sec.id, item.id, (prev) => ({
                          ...prev,
                          hidden: !prev.hidden,
                        }))
                      }
                      className="p-1 rounded cursor-pointer"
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
                      className="p-1 rounded cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                      title="Remove from resume"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Borderless Auto-Sizing Body */}
                <div className="px-4 py-3">
                  {renderEntryCardBody(sec.kind, item, (fn) =>
                    updateSectionItem(sec.id, item.id, fn),
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    );
  };

  // ============================================================================
  // Desktop Details Tab: Section Sidebar Rail + Focused Section Canvas
  // ============================================================================
  const renderDesktopDetailsTab = () => {
    const focusedSection = resume.sections.find(
      (s) => s.id === selectedDetailId,
    );

    return (
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* Narrow Section Rail */}
        <aside
          className="w-[156px] xl:w-[168px] shrink-0 border-r flex flex-col min-h-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1">
            {/* Header & Contact */}
            <button
              type="button"
              onClick={() => {
                setSelectedDetailId("__header__");
                setFocusSectionId("__header__");
              }}
              className="w-full px-2.5 py-2 rounded-lg text-left text-xs font-medium flex items-center gap-2 cursor-pointer transition-colors"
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
              className="my-1.5 border-t"
              style={{ borderColor: "var(--border-subtle)" }}
            />

            <div
              className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Sections
            </div>

            {resume.sections.map((sec) => {
              const active = selectedDetailId === sec.id;
              const Icon = getSectionIcon(sec.kind);
              const isDropTarget =
                dragOverSectionId === sec.id && dragSectionId !== sec.id;

              return (
                <button
                  key={sec.id}
                  type="button"
                  draggable
                  onDragStart={(e) => {
                    setDragSectionId(sec.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragOver={(e) => {
                    if (!dragSectionId || dragSectionId === sec.id) return;
                    e.preventDefault();
                    setDragOverSectionId(sec.id);
                  }}
                  onDragLeave={() => {
                    if (dragOverSectionId === sec.id)
                      setDragOverSectionId(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleDropSectionInRail(sec.id);
                  }}
                  onDragEnd={() => {
                    setDragSectionId(null);
                    setDragOverSectionId(null);
                  }}
                  onClick={() => {
                    setSelectedDetailId(sec.id);
                    setFocusSectionId(sec.id);
                    setFocusItemId(null);
                  }}
                  className="group/rail w-full px-2 py-2 rounded-lg text-left text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors border"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    borderColor: isDropTarget
                      ? "var(--accent)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                    opacity: sec.hidden ? 0.55 : 1,
                  }}
                >
                  <GripVertical
                    className="w-3 h-3 shrink-0 opacity-35 group-hover/rail:opacity-80 cursor-grab"
                    style={{ color: "var(--text-muted)" }}
                  />
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate flex-1">{sec.title}</span>
                  {twoColumn && (
                    <span
                      className="text-[9px] uppercase px-1 rounded"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {sec.column === "side" ? "S" : "M"}
                    </span>
                  )}
                  <span
                    className="text-[10px] tabular-nums shrink-0"
                    style={{ opacity: 0.7 }}
                  >
                    {sec.items.length}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Pinned Add Custom Section Footer */}
          <div
            className="p-2 border-t shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {addingSectionOpen ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const title = newSectionTitle.trim();
                  if (!title) return;
                  const newSec: ResumeSection = {
                    id: dossierUid("sec"),
                    kind: "custom",
                    title,
                    column: twoColumn ? "side" : "main",
                    hidden: false,
                    customStructure: newSectionStructure,
                    items: [],
                  };
                  onUpdateResume(resume.id, (prev) => ({
                    ...prev,
                    sections: [...prev.sections, newSec],
                  }));
                  setSelectedDetailId(newSec.id);
                  setNewSectionTitle("");
                  setAddingSectionOpen(false);
                }}
                className="space-y-1.5"
              >
                <input
                  type="text"
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  placeholder="Section title..."
                  autoFocus
                  className="w-full px-2 py-1 rounded border text-xs bg-transparent focus:outline-none"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <select
                  value={newSectionStructure}
                  onChange={(e) =>
                    setNewSectionStructure(
                      e.target.value as BioCustomStructure,
                    )
                  }
                  className="w-full px-2 py-1 rounded border text-[11px]"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <option value="entries">Entries</option>
                  <option value="tags">Tag Groups</option>
                  <option value="prose">Freeform Prose</option>
                  <option value="kv">Key-Value</option>
                </select>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setAddingSectionOpen(false)}
                    className="flex-1 py-1 rounded border text-[11px] cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="flex-1 py-1 rounded text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Add
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingSectionOpen(true)}
                className="w-full py-1.5 px-2 rounded-lg border border-dashed text-xs font-medium inline-flex items-center justify-center gap-1 cursor-pointer hover:opacity-85"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Section</span>
              </button>
            )}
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
      <div className="flex items-center gap-1.5">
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
              onClick={() => setZoomMode(mode)}
              className="px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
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
          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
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
      {/* Top Bar spanning across both panes */}
      <header
        className="px-3 lg:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBack}
            className="min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0 hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Resumes</span>
          </button>

          <div className="min-w-0 flex-1 flex flex-col sm:flex-row sm:items-baseline gap-0.5 sm:gap-2">
            <input
              type="text"
              value={resume.title}
              onChange={(e) =>
                onUpdateResume(resume.id, { title: e.target.value })
              }
              placeholder="Resume Title"
              className="bg-transparent text-sm font-semibold focus:outline-none truncate min-w-[120px]"
            />
            <input
              type="text"
              value={resume.targetRole}
              onChange={(e) =>
                onUpdateResume(resume.id, { targetRole: e.target.value })
              }
              placeholder="Target Role..."
              className="bg-transparent text-xs focus:outline-none truncate min-w-[100px]"
              style={{ color: "var(--text-muted)" }}
            />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onDuplicateResume(resume.id)}
            className="min-h-[34px] px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-85"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Duplicate</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
                  className="absolute right-0 top-full mt-1.5 z-40 w-48 rounded-xl border p-1.5 shadow-xl space-y-0.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <button
                    type="button"
                    onClick={handlePrintPdf}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs inline-flex items-center gap-2 hover:opacity-80 cursor-pointer"
                    style={{ backgroundColor: "var(--bg-canvas)" }}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / Save as PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyMarkdown}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs inline-flex items-center gap-2 hover:opacity-80 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Markdown</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs inline-flex items-center gap-2 hover:opacity-80 cursor-pointer"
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
          {/* Top Horizontal Tab Strip: Details | Display | Templates | Format | Jobs Hunt */}
          <div
            className="px-4 pt-2 border-b flex items-center gap-1 overflow-x-auto shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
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
                  className="px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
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

        {/* Right Pane: Live Paged Preview */}
        <section
          className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden"
          style={{ backgroundColor: "var(--bg-surface-subtle)" }}
        >
          {renderPreviewToolbar()}
          <div className="flex-1 min-h-0 overflow-auto p-6 flex justify-center items-start">
            <ResumePaperCanvas
              resume={resume}
              currentPage={currentPage}
              zoomMode={zoomMode}
              showGuides={showGuides}
              interactive={true}
              activeFocusSectionId={focusSectionId}
              activeFocusItemId={focusItemId}
              onPageCountChange={setPageCount}
              onFocusBlock={handleFocusBlock}
            />
          </div>
        </section>
      </div>

      {/* Mobile 1-Pane Cockpit (< 1024px) */}
      <div className="flex lg:hidden flex-1 min-h-0 flex-col overflow-hidden relative">
        {/* Horizontal scrollable strip: Header + Sections + Templates + Display + Format + Jobs Hunt */}
        <div
          className="px-3 py-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setMobileTab("__header__")}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor:
                mobileTab === "__header__"
                  ? "var(--accent)"
                  : "var(--bg-canvas)",
              color:
                mobileTab === "__header__"
                  ? "var(--accent-fg)"
                  : "var(--text-secondary)",
            }}
          >
            Header
          </button>

          {resume.sections.map((sec) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => setMobileTab(sec.id)}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor:
                  mobileTab === sec.id ? "var(--accent)" : "var(--bg-canvas)",
                color:
                  mobileTab === sec.id
                    ? "var(--accent-fg)"
                    : "var(--text-secondary)",
              }}
            >
              {sec.title}
            </button>
          ))}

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
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
              style={{
                backgroundColor:
                  mobileTab === id ? "var(--accent)" : "var(--bg-canvas)",
                color:
                  mobileTab === id
                    ? "var(--accent-fg)"
                    : "var(--text-secondary)",
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Mobile Tab Content */}
        <div className="flex-1 min-h-0 overflow-y-auto p-3.5 pb-24">
          {mobileTab === "__header__" && renderFocusedHeaderEditor()}
          {selectedMobileSection && renderFocusedSection(selectedMobileSection)}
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

        {/* Floating Preview Button */}
        <button
          type="button"
          onClick={() => setMobilePreviewOpen(true)}
          className="fixed bottom-20 right-4 z-30 min-h-[44px] px-4 rounded-full shadow-lg text-xs font-semibold inline-flex items-center gap-2 cursor-pointer"
          style={{
            backgroundColor: "var(--accent)",
            color: "var(--accent-fg)",
          }}
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>Preview</span>
        </button>

        {/* Mobile Full-screen Preview Modal */}
        {mobilePreviewOpen && (
          <div
            className="fixed inset-0 z-50 flex flex-col"
            style={{ backgroundColor: "var(--bg-surface-subtle)" }}
          >
            <div
              className="px-3 py-2.5 border-b flex items-center justify-between gap-2 shrink-0"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <span className="text-xs font-semibold truncate">
                {resume.title}
              </span>
              <button
                type="button"
                onClick={() => setMobilePreviewOpen(false)}
                className="min-h-[34px] px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </button>
            </div>
            {renderPreviewToolbar()}
            <div className="flex-1 min-h-0 overflow-auto p-4 flex justify-center items-start">
              <ResumePaperCanvas
                resume={resume}
                currentPage={currentPage}
                zoomMode={zoomMode}
                showGuides={showGuides}
                interactive={true}
                onPageCountChange={setPageCount}
                onFocusBlock={(t) => {
                  setMobilePreviewOpen(false);
                  handleFocusBlock(t);
                }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Spacious Popover (Desktop) / 80vh Bottom Sheet (Mobile) Bio Slot Picker */}
      <BioSlotPicker
        open={slotPickerTarget !== null}
        target={slotPickerTarget}
        bio={bio}
        alreadySlottedIds={pickerSlottedIds}
        onClose={() => {
          setSlotPickerTarget(null);
          setSlotPickerSectionId(null);
        }}
        onSelectHeader={(hdr: BioHeaderProfile) => {
          updateHeaderData(() => slotHeaderFromBio(hdr, false));
          onToast("Header slotted from Bio", "success");
        }}
        onSlotSummary={(sum: BioSummaryItem) => {
          if (!slotPickerSectionId) return;
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [...s.items, slotSummaryFromBio(sum, false)],
          }));
        }}
        onSlotTimeline={(tl: BioTimelineEntry) => {
          if (!slotPickerSectionId) return;
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [...s.items, slotTimelineFromBio(tl, false)],
          }));
        }}
        onSlotProject={(proj: BioProjectItem) => {
          if (!slotPickerSectionId) return;
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [...s.items, slotProjectFromBio(proj, false)],
          }));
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
            return {
              ...s,
              items: [...s.items, slotSkillFromBio(tok, grp, false)],
            };
          });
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
          updateSection(slotPickerSectionId, (s) => ({
            ...s,
            items: [...s.items, slotCustomEntryFromBio(cSec, item, false)],
          }));
        }}
      />
    </div>
  );
};

// Skills chip editor with live Bio autocomplete suggestions
const SkillsSectionEditor: React.FC<{
  sec: ResumeSection;
  skillInput: string;
  onSkillInputChange: (val: string) => void;
  allBioSkills: { token: BioSkillToken; group: BioSkillGroup }[];
  onAddManualSkill: (name: string, category?: string) => void;
  onSlotBioSkill: (token: BioSkillToken, group: BioSkillGroup) => void;
  onRemoveSkill: (itemId: string) => void;
  onToggleHideSkill: (itemId: string) => void;
  onToggleLinkSkill: (item: ResumeSkillItem) => void;
  onSaveSkillToBio: (item: ResumeSkillItem) => void;
}> = ({
  sec,
  skillInput,
  onSkillInputChange,
  allBioSkills,
  onAddManualSkill,
  onSlotBioSkill,
  onRemoveSkill,
  onToggleHideSkill,
  onToggleLinkSkill,
  onSaveSkillToBio,
}) => {
  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const skills = sec.items as ResumeSkillItem[];
  const existingBioIds = useMemo(
    () => new Set(skills.map((s) => s.bioSourceId).filter(Boolean)),
    [skills],
  );

  const suggestions = useMemo(() => {
    const q = skillInput.trim().toLowerCase();
    if (!q) return [];
    return allBioSkills
      .filter(
        ({ token }) =>
          !existingBioIds.has(token.id) && token.name.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [skillInput, allBioSkills, existingBioIds]);

  const selectedSkill = skills.find((s) => s.id === selectedSkillId) ?? null;

  return (
    <div className="space-y-2.5">
      {/* Live Bio autocomplete input */}
      <div className="relative">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = skillInput.trim();
            if (!trimmed) return;
            const exactBio = suggestions.find(
              ({ token }) => token.name.toLowerCase() === trimmed.toLowerCase(),
            );
            if (exactBio) {
              onSlotBioSkill(exactBio.token, exactBio.group);
            } else {
              onAddManualSkill(trimmed, "General");
            }
            onSkillInputChange("");
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={skillInput}
            onChange={(e) => onSkillInputChange(e.target.value)}
            placeholder="Type skill (live Bio suggestions) & press Enter..."
            className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs bg-transparent focus:outline-none"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          />
          <button
            type="submit"
            className="h-7 px-2.5 rounded-lg text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            Add
          </button>
        </form>

        {suggestions.length > 0 && (
          <div
            className="absolute left-0 right-0 top-full mt-1 z-20 rounded-lg border p-1 shadow-lg space-y-0.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="px-2 py-0.5 text-[10px] font-semibold"
              style={{ color: "var(--text-muted)" }}
            >
              From Bio
            </div>
            {suggestions.map(({ token, group }) => (
              <button
                key={token.id}
                type="button"
                onClick={() => {
                  onSlotBioSkill(token, group);
                  onSkillInputChange("");
                }}
                className="w-full text-left px-2 py-1.5 rounded text-xs flex items-center justify-between hover:opacity-85 cursor-pointer"
                style={{ backgroundColor: "var(--bg-canvas)" }}
              >
                <span className="font-medium">{token.name}</span>
                <span
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  {group.category}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Chips */}
      {skills.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {skills.map((sk) => {
            const active = selectedSkillId === sk.id;
            return (
              <div
                key={sk.id}
                className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-md border text-xs transition-colors"
                style={{
                  backgroundColor: active
                    ? "var(--bg-elevated)"
                    : "var(--bg-canvas)",
                  borderColor: active
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  opacity: sk.hidden ? 0.45 : 1,
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setSelectedSkillId((cur) => (cur === sk.id ? null : sk.id))
                  }
                  className="cursor-pointer font-medium"
                >
                  {sk.name}
                </button>
                <button
                  type="button"
                  onClick={() => onToggleHideSkill(sk.id)}
                  className="p-0.5 cursor-pointer"
                  style={{
                    color: sk.hidden ? "var(--danger)" : "var(--text-muted)",
                  }}
                  title={sk.hidden ? "Show skill" : "Hide skill"}
                >
                  {sk.hidden ? (
                    <EyeOff className="w-3 h-3" />
                  ) : (
                    <Eye className="w-3 h-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveSkill(sk.id)}
                  className="p-0.5 cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label={`Remove ${sk.name}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Selected skill sync action bar */}
      {selectedSkill && (
        <div
          className="px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-xs"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <span className="truncate">
            <strong>{selectedSkill.name}</strong>
            {selectedSkill.category ? ` · ${selectedSkill.category}` : ""}
          </span>
          <BioSyncStatusChip
            hasBioSource={Boolean(selectedSkill.bioSourceId)}
            linked={Boolean(selectedSkill.linkWithBio)}
            onToggleLink={() => onToggleLinkSkill(selectedSkill)}
            onSaveToBio={() => onSaveSkillToBio(selectedSkill)}
          />
        </div>
      )}
    </div>
  );
};
