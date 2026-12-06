import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  FileText,
  GripVertical,
  History,
  ImagePlus,
  Layers,
  ListTree,
  Minimize2,
  Plus,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Unlink,
  UploadCloud,
  X,
} from "lucide-react";
import type {
  ResumeBankItem,
  ResumeBankItemKind,
  ResumeBulletItem,
  ResumeCareerBank,
  ResumeCustomSectionDef,
  ResumeEntryOverride,
  ResumeFontId,
  ResumeHeaderOverride,
  ResumeRecord,
  ResumeSectionEntry,
  ResumeSectionInstance,
  ResumeSectionKind,
  ResumeStatus,
  ResumeStyleConfig,
} from "../../types/resume";
import {
  BANK_KIND_META,
  buildResumeEntryFromBankItem,
  compressResumeCoverImage,
  computeOneClickPageFit,
  createResumeSnapshot,
  createResumeUid,
  PAPER_DIMENSIONS_PX,
  resolveResumeData,
  RESUME_ACCENT_SWATCHES,
  RESUME_FONT_OPTIONS,
  RESUME_STATUS_OPTIONS,
  RESUME_TEMPLATE_OPTIONS,
  SECTION_KIND_DEFAULT_COLUMN,
  structuredCloneSafe,
  type ResolvedResumeEntry,
} from "../../lib/resumeUtils";
import {
  buildResumePortableBundle,
  downloadTextFile,
  formatResumeAsMarkdown,
  formatResumeAsPlainText,
} from "../../lib/resumeImportExport";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { ResumePaperCanvas } from "./ResumePaperCanvas";

interface ResumeStudioProps {
  resume: ResumeRecord;
  bank: ResumeCareerBank;
  customCoverDataUrl?: string;
  onUpdateResume: (
    updater: Partial<ResumeRecord> | ((prev: ResumeRecord) => ResumeRecord),
  ) => void;
  onUpdateBank: (updater: (prev: ResumeCareerBank) => ResumeCareerBank) => void;
  onBackToShelf: () => void;
  onOpenCareerBank: () => void;
  onPrintResume: (resume: ResumeRecord) => void;
  onDuplicateResume: (resumeId: string) => void;
  onSaveCustomCover: (dataUrl: string) => Promise<void>;
  onDeleteCustomCover: () => Promise<void>;
  onToast: (message: string, tone?: "success" | "error" | "neutral") => void;
}

type StudioTab = "content" | "design" | "job" | "snapshots";
type ZoomMode = "fit" | "75" | "100";

const STANDARD_ADDABLE_SECTIONS: Array<{
  kind: Exclude<ResumeBankItemKind, "custom">;
  label: string;
}> = [
  { kind: "summary", label: "Summary" },
  { kind: "experience", label: "Experience" },
  { kind: "projects", label: "Projects" },
  { kind: "skills", label: "Skills" },
  { kind: "education", label: "Education" },
  { kind: "certifications", label: "Certifications" },
  { kind: "awards", label: "Awards" },
  { kind: "links", label: "Links & Profiles" },
];

function reorderList<T>(items: T[], fromIdx: number, toIdx: number): T[] {
  if (
    fromIdx === toIdx ||
    fromIdx < 0 ||
    toIdx < 0 ||
    fromIdx >= items.length ||
    toIdx >= items.length
  ) {
    return items;
  }
  const next = [...items];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export const ResumeStudio: React.FC<ResumeStudioProps> = ({
  resume,
  bank,
  customCoverDataUrl,
  onUpdateResume,
  onUpdateBank,
  onBackToShelf,
  onOpenCareerBank,
  onPrintResume,
  onDuplicateResume,
  onSaveCustomCover,
  onDeleteCustomCover,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<StudioTab>("content");
  const [mobilePane, setMobilePane] = useState<"builder" | "preview">("builder");
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [sectionDrawerOpen, setSectionDrawerOpen] = useState(false);
  const [headerExpanded, setHeaderExpanded] = useState(false);
  const [expandedEntryIds, setExpandedEntryIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [linkingSectionId, setLinkingSectionId] = useState<string | null>(null);
  const [newPieceSectionId, setNewPieceSectionId] = useState<string | null>(
    null,
  );
  const [newPieceTitle, setNewPieceTitle] = useState("");
  const [newPieceSubtitle, setNewPieceSubtitle] = useState("");
  const [newPieceDate, setNewPieceDate] = useState("");
  const [addSectionOpen, setAddSectionOpen] = useState(false);

  const [measuredHeightPx, setMeasuredHeightPx] = useState<number>(0);
  const [measuredPageCount, setMeasuredPageCount] = useState<number>(1);
  const [fitUndoStyle, setFitUndoStyle] = useState<ResumeStyleConfig | null>(
    null,
  );
  const [snapshotName, setSnapshotName] = useState("");
  const [snapshotNote, setSnapshotNote] = useState("");

  const [dragSectionIdx, setDragSectionIdx] = useState<number | null>(null);
  const [dragEntryInfo, setDragEntryInfo] = useState<{
    sectionId: string;
    index: number;
  } | null>(null);
  const [dragBulletInfo, setDragBulletInfo] = useState<{
    entryId: string;
    index: number;
  } | null>(null);

  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const [previewContainerWidth, setPreviewContainerWidth] =
    useState<number>(680);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const sectionDomRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useBackHandler(exportMenuOpen, BACK_PRIORITY.POPOVER, () => {
    setExportMenuOpen(false);
  });

  useBackHandler(sectionDrawerOpen, BACK_PRIORITY.SHEET, () => {
    setSectionDrawerOpen(false);
  });

  useBackHandler(Boolean(linkingSectionId), BACK_PRIORITY.POPOVER, () => {
    setLinkingSectionId(null);
  });

  useEffect(() => {
    const el = previewViewportRef.current;
    if (!el) return;
    const measure = () => {
      setPreviewContainerWidth(Math.max(260, el.clientWidth));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mobilePane]);

  const resolved = useMemo(
    () => resolveResumeData(resume, bank),
    [resume, bank],
  );

  const paper =
    PAPER_DIMENSIONS_PX[resume.style.paperSize] ?? PAPER_DIMENSIONS_PX.a4;

  const previewScale = useMemo(() => {
    if (zoomMode === "100") return 1;
    if (zoomMode === "75") return 0.75;
    const available = Math.max(240, previewContainerWidth - 32);
    return Math.min(1, Number((available / paper.width).toFixed(3)));
  }, [zoomMode, previewContainerWidth, paper.width]);

  const overflowPx = Math.max(0, measuredHeightPx - paper.height);

  const updateStyle = (patch: Partial<ResumeStyleConfig>) => {
    onUpdateResume((prev) => ({
      ...prev,
      style: { ...prev.style, ...patch },
    }));
  };

  const updateSectionById = (
    sectionId: string,
    updater: (sec: ResumeSectionInstance) => ResumeSectionInstance,
  ) => {
    onUpdateResume((prev) => ({
      ...prev,
      sections: prev.sections.map((s) => (s.id === sectionId ? updater(s) : s)),
    }));
  };

  const updateEntryById = (
    sectionId: string,
    entryId: string,
    updater: (entry: ResumeSectionEntry) => ResumeSectionEntry,
  ) => {
    updateSectionById(sectionId, (sec) => ({
      ...sec,
      entries: sec.entries.map((e) => (e.id === entryId ? updater(e) : e)),
    }));
  };

  const toggleEntryExpanded = (entryId: string) => {
    setExpandedEntryIds((prev) => {
      const next = new Set(prev);
      if (next.has(entryId)) next.delete(entryId);
      else next.add(entryId);
      return next;
    });
  };

  const bodySections = useMemo(
    () => resume.sections.filter((s) => s.kind !== "header"),
    [resume.sections],
  );

  const reorderBodySections = (fromBodyIdx: number, toBodyIdx: number) => {
    const headerSecs = resume.sections.filter((s) => s.kind === "header");
    const bodySecs = resume.sections.filter((s) => s.kind !== "header");
    const reordered = reorderList(bodySecs, fromBodyIdx, toBodyIdx);
    onUpdateResume((prev) => ({
      ...prev,
      sections: [...headerSecs, ...reordered],
    }));
  };

  const handleHeaderOverrideField = <K extends keyof ResumeHeaderOverride>(
    field: K,
    value: ResumeHeaderOverride[K],
  ) => {
    const headerSec = resolved.headerSection;
    if (!headerSec) {
      const newSec: ResumeSectionInstance = {
        id: createResumeUid("rsec"),
        kind: "header",
        heading: "Header",
        visible: true,
        headerVariantId: bank.defaultHeaderId || bank.headers[0]?.id,
        headerOverride: { [field]: value },
        entries: [],
      };
      onUpdateResume((prev) => ({
        ...prev,
        sections: [newSec, ...prev.sections],
      }));
      return;
    }

    updateSectionById(headerSec.id, (sec) => ({
      ...sec,
      headerOverride: {
        ...(sec.headerOverride ?? {}),
        [field]: value,
      },
    }));
  };

  const handleResetHeaderOverride = () => {
    if (!resolved.headerSection) return;
    updateSectionById(resolved.headerSection.id, (sec) => {
      const copy = { ...sec };
      delete copy.headerOverride;
      return copy;
    });
    onToast("Header reset to Master Career Bank profile", "neutral");
  };

  const handlePushHeaderToMaster = () => {
    if (!resolved.header || !resolved.headerSection?.headerOverride) return;
    const targetVariantId =
      resolved.headerSection.headerVariantId || bank.defaultHeaderId;
    const override = resolved.headerSection.headerOverride;
    const now = new Date().toISOString();

    onUpdateBank((prev) => ({
      ...prev,
      headers: prev.headers.map((h) =>
        h.id === targetVariantId
          ? {
              ...h,
              ...override,
              updatedAt: now,
            }
          : h,
      ),
    }));
    updateSectionById(resolved.headerSection.id, (sec) => {
      const copy = { ...sec };
      delete copy.headerOverride;
      return copy;
    });
    onToast("Master Header updated across linked resumes", "success");
  };

  const handleSetEntryOverrideField = (
    sectionId: string,
    entryId: string,
    patch: Partial<ResumeEntryOverride>,
  ) => {
    updateEntryById(sectionId, entryId, (entry) => ({
      ...entry,
      override: {
        ...(entry.override ?? {}),
        ...patch,
      },
    }));
  };

  const handleResetEntryOverride = (sectionId: string, entryId: string) => {
    updateEntryById(sectionId, entryId, (entry) => {
      const next = { ...entry };
      delete next.override;
      return next;
    });
    onToast("Reset to Master Career Bank piece", "neutral");
  };

  const handlePushEntryOverrideToMaster = (
    sectionId: string,
    item: ResolvedResumeEntry,
  ) => {
    if (!item.bankItem || !item.variant || !item.isOverridden) {
      return;
    }
    const now = new Date().toISOString();
    const ov = item.entry.override;
    const bankItemId = item.bankItem.id;
    const variantId = item.variant.id;
    const filteredBullets = item.bullets.filter(
      (b) => !item.hiddenBulletIds.has(b.id),
    );

    onUpdateBank((prev) => ({
      ...prev,
      items: prev.items.map((bi) => {
        if (bi.id !== bankItemId) return bi;
        return {
          ...bi,
          location: ov?.location ?? bi.location,
          url: ov?.url ?? bi.url,
          updatedAt: now,
          variants: bi.variants.map((v) => {
            if (v.id !== variantId) return v;
            return {
              ...v,
              ...(ov?.title !== undefined ? { titleOverride: ov.title } : {}),
              ...(ov?.subtitle !== undefined
                ? { subtitleOverride: ov.subtitle }
                : {}),
              ...(ov?.dateText !== undefined
                ? { dateTextOverride: ov.dateText }
                : {}),
              summary: ov?.summary ?? v.summary,
              bullets: structuredCloneSafe(filteredBullets),
              tags: ov?.tags ? [...ov.tags] : v.tags,
              updatedAt: now,
            };
          }),
        };
      }),
    }));

    updateEntryById(sectionId, item.entry.id, (entry) => {
      const next = { ...entry };
      delete next.override;
      return next;
    });

    onToast("Pushed override into Master Career Bank variant", "success");
  };

  const handleToggleBulletVisible = (
    sectionId: string,
    resolvedEntry: ResolvedResumeEntry,
    bulletId: string,
  ) => {
    const currentHidden = new Set(
      resolvedEntry.entry.override?.hiddenBulletIds ?? [],
    );
    if (currentHidden.has(bulletId)) currentHidden.delete(bulletId);
    else currentHidden.add(bulletId);
    handleSetEntryOverrideField(sectionId, resolvedEntry.entry.id, {
      hiddenBulletIds: Array.from(currentHidden),
    });
  };

  const handleUpdateBulletsOverride = (
    sectionId: string,
    resolvedEntry: ResolvedResumeEntry,
    nextBullets: ResumeBulletItem[],
  ) => {
    handleSetEntryOverrideField(sectionId, resolvedEntry.entry.id, {
      bullets: nextBullets,
    });
  };

  const handleLinkBankItem = (sectionId: string, bankItem: ResumeBankItem) => {
    const newEntry = buildResumeEntryFromBankItem(bankItem);
    updateSectionById(sectionId, (sec) => ({
      ...sec,
      visible: true,
      entries: [...sec.entries, newEntry],
    }));
    setLinkingSectionId(null);
  };

  const handleCreateCustomPieceInline = (section: ResumeSectionInstance) => {
    const title = newPieceTitle.trim();
    if (!title) return;
    const now = new Date().toISOString();
    const kind: ResumeBankItemKind =
      section.kind === "header" ? "custom" : section.kind;
    const varId = createResumeUid("var");
    const newItem: ResumeBankItem = {
      id: createResumeUid("bit"),
      kind,
      ...(kind === "custom" && section.customSectionId
        ? { customSectionId: section.customSectionId }
        : {}),
      title,
      subtitle: newPieceSubtitle.trim(),
      location: "",
      dateText: newPieceDate.trim(),
      defaultVariantId: varId,
      createdAt: now,
      updatedAt: now,
      variants: [
        {
          id: varId,
          name: "Standard",
          summary: "",
          bullets: [],
          tags: [],
          updatedAt: now,
        },
      ],
    };

    onUpdateBank((prev) => ({
      ...prev,
      items: [newItem, ...prev.items],
    }));
    const entry = buildResumeEntryFromBankItem(newItem, varId);
    updateSectionById(section.id, (sec) => ({
      ...sec,
      visible: true,
      entries: [...sec.entries, entry],
    }));
    setNewPieceTitle("");
    setNewPieceSubtitle("");
    setNewPieceDate("");
    setNewPieceSectionId(null);
    setExpandedEntryIds((prev) => new Set(prev).add(entry.id));
    onToast("Created piece in Career Bank & linked to resume", "success");
  };

  const handleAddSection = (
    kind: ResumeSectionKind,
    customDef?: ResumeCustomSectionDef,
  ) => {
    const heading =
      kind === "custom" && customDef
        ? customDef.label
        : kind === "header"
          ? "Header"
          : BANK_KIND_META[kind].defaultHeading;

    const newSec: ResumeSectionInstance = {
      id: createResumeUid("rsec"),
      kind,
      ...(kind === "custom" && customDef ? { customSectionId: customDef.id } : {}),
      heading,
      visible: true,
      columnPlacement: SECTION_KIND_DEFAULT_COLUMN[kind],
      entries: [],
    };
    onUpdateResume((prev) => ({
      ...prev,
      sections: [...prev.sections, newSec],
    }));
    setAddSectionOpen(false);
  };

  const handleOneClickFit = (targetPages: 1 | 2) => {
    const result = computeOneClickPageFit(
      resume.style,
      measuredHeightPx || paper.height,
      targetPages,
    );
    if (!result.changed) {
      onToast(result.message, "neutral");
      return;
    }
    setFitUndoStyle(structuredCloneSafe(resume.style));
    updateStyle(result.style);
    onToast(result.message, "success");
  };

  const handleUndoFit = () => {
    if (!fitUndoStyle) return;
    updateStyle(fitUndoStyle);
    setFitUndoStyle(null);
    onToast("Restored typography & spacing before Fit", "neutral");
  };

  const handleCopyPlainText = async () => {
    const text = formatResumeAsPlainText(resolved, resume);
    try {
      await navigator.clipboard.writeText(text);
      onToast("Copied clean ATS plain text to clipboard", "success");
    } catch {
      onToast("Clipboard access unavailable — use Markdown export instead", "error");
    }
    setExportMenuOpen(false);
  };

  const handleDownloadMarkdown = () => {
    const md = formatResumeAsMarkdown(resolved, resume);
    const slug =
      resume.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "resume";
    downloadTextFile(`${slug}.md`, md, "text/markdown;charset=utf-8");
    setExportMenuOpen(false);
    onToast("Downloaded Markdown resume", "success");
  };

  const handleExportSingleJson = () => {
    const bundle = buildResumePortableBundle([resume], bank, "single");
    const slug =
      resume.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "resume";
    downloadTextFile(
      `${slug}.kanso-resume.json`,
      JSON.stringify(bundle, null, 2),
      "application/json",
    );
    setExportMenuOpen(false);
    onToast("Exported portable JSON bundle", "success");
  };

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const snap = createResumeSnapshot(
      resume,
      snapshotName || `Version ${resume.snapshots.length + 1}`,
      snapshotNote,
    );
    onUpdateResume((prev) => ({
      ...prev,
      snapshots: [snap, ...prev.snapshots],
    }));
    setSnapshotName("");
    setSnapshotNote("");
    onToast(`Saved snapshot "${snap.name}"`, "success");
  };

  const handleRestoreSnapshot = (snapshotId: string) => {
    const snap = resume.snapshots.find((s) => s.id === snapshotId);
    if (!snap) return;
    onUpdateResume((prev) => ({
      ...prev,
      style: structuredCloneSafe(snap.style),
      sections: structuredCloneSafe(snap.sections),
      targetRole: snap.targetRole,
      companyName: snap.companyName,
      coverNote: snap.coverNote,
    }));
    onToast(`Restored snapshot "${snap.name}"`, "success");
  };

  const handleDeleteSnapshot = (snapshotId: string) => {
    onUpdateResume((prev) => ({
      ...prev,
      snapshots: prev.snapshots.filter((s) => s.id !== snapshotId),
    }));
  };

  const handlePickCoverImage = async (file: File | null) => {
    if (!file) return;
    try {
      const dataUrl = await compressResumeCoverImage(file);
      await onSaveCustomCover(dataUrl);
      onToast("Updated local book cover image", "success");
    } catch {
      onToast("Could not process cover image", "error");
    }
  };

  const scrollToSection = (sectionId: string) => {
    setSectionDrawerOpen(false);
    setActiveTab("content");
    setMobilePane("builder");
    window.setTimeout(() => {
      sectionDomRefs.current[sectionId]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    }, 60);
  };

  const isTwoCol = resume.style.templateId === "compact-two-col";

  return (
    <div
      className="flex-1 min-h-0 h-full flex flex-col overflow-hidden"
      style={{
        backgroundColor: "var(--bg-canvas)",
        color: "var(--text-primary)",
      }}
    >
      {/* Top Studio Header Bar */}
      <header
        className="shrink-0 px-3 sm:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackToShelf}
            className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            aria-label="Back to Resumes shelf"
            title="Back to Resumes shelf"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <input
            type="text"
            value={resume.title}
            onChange={(e) => onUpdateResume({ title: e.target.value })}
            className="min-w-0 flex-1 max-w-md bg-transparent border border-transparent focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface-subtle)] rounded-lg px-2 py-1 text-sm sm:text-base font-display font-bold outline-none truncate"
            style={{ color: "var(--text-primary)" }}
            aria-label="Resume title"
          />

          <select
            value={resume.status}
            onChange={(e) =>
              onUpdateResume({ status: e.target.value as ResumeStatus })
            }
            className="hidden sm:block h-8 px-2.5 rounded-lg border text-xs font-medium outline-none cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            aria-label="Application status"
          >
            {RESUME_STATUS_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Page fit indicator */}
          <div
            className="hidden md:flex items-center gap-2 px-2.5 h-8 rounded-lg border text-xs font-mono tabular-nums"
            style={{
              backgroundColor:
                measuredPageCount > 1
                  ? "color-mix(in srgb, var(--warning) 10%, var(--bg-surface))"
                  : "var(--bg-surface-subtle)",
              borderColor:
                measuredPageCount > 1
                  ? "color-mix(in srgb, var(--warning) 40%, var(--border-subtle))"
                  : "var(--border-subtle)",
              color:
                measuredPageCount > 1
                  ? "var(--warning)"
                  : "var(--text-secondary)",
            }}
          >
            <span>
              {measuredPageCount} {measuredPageCount === 1 ? "page" : "pages"}
            </span>
            {overflowPx > 0 && (
              <>
                <span className="opacity-60">· +{overflowPx}px</span>
                <button
                  type="button"
                  onClick={() => handleOneClickFit(1)}
                  className="underline font-sans font-semibold cursor-pointer"
                >
                  Fit 1p
                </button>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={onOpenCareerBank}
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title="Manage Master Career Bank"
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Career Bank</span>
          </button>

          <button
            type="button"
            onClick={() => onPrintResume(resume)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Print / PDF</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-xs font-semibold hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              aria-label="Export and resume actions"
            >
              <Download className="w-3.5 h-3.5" />
              <ChevronDown className="w-3 h-3" />
            </button>

            {exportMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setExportMenuOpen(false)}
                />
                <div
                  className="absolute right-0 mt-1.5 w-56 rounded-xl border p-1.5 z-40"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onPrintResume(resume);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print / Save as PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyPlainText()}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Clean ATS Plain Text</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>Download Markdown (.md)</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportSingleJson}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <FileCode2 className="w-3.5 h-3.5" />
                    <span>Export Portable JSON</span>
                  </button>
                  <div
                    className="my-1 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onDuplicateResume(resume.id);
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicate Resume</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onOpenCareerBank();
                    }}
                    className="sm:hidden w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Open Career Bank</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Builder / Preview Switcher */}
      <div
        className="lg:hidden shrink-0 px-3 py-2 border-b flex items-center justify-between gap-2"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="grid grid-cols-2 p-0.5 rounded-lg border flex-1"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setMobilePane("builder")}
            className="h-7 rounded-md text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor:
                mobilePane === "builder" ? "var(--accent-soft)" : "transparent",
              color:
                mobilePane === "builder"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            Builder
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("preview")}
            className="h-7 rounded-md text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor:
                mobilePane === "preview" ? "var(--accent-soft)" : "transparent",
              color:
                mobilePane === "preview"
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            Preview ({measuredPageCount}p)
          </button>
        </div>

        {mobilePane === "builder" ? (
          <button
            type="button"
            onClick={() => setSectionDrawerOpen(true)}
            className="h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <ListTree className="w-3.5 h-3.5" />
            <span>Sections</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleCopyPlainText()}
            className="h-8 px-2.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy Text</span>
          </button>
        )}
      </div>

      {/* Main Split Body */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Left Builder Pane */}
        <section
          className={`min-h-0 flex-col border-r overflow-hidden ${
            mobilePane === "builder" ? "flex flex-1" : "hidden"
          } lg:flex lg:flex-none lg:w-[46%] xl:w-[43%]`}
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Builder Sub-tabs */}
          <div
            className="shrink-0 px-3 sm:px-4 py-2 border-b flex items-center gap-1 overflow-x-auto no-scrollbar"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {(
              [
                { id: "content", label: "Content", icon: Layers },
                { id: "design", label: "Design & Fit", icon: SlidersHorizontal },
                { id: "job", label: "Job & Notes", icon: FileText },
                {
                  id: "snapshots",
                  label: `Snapshots (${resume.snapshots.length})`,
                  icon: History,
                },
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Scrollable Builder Area */}
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4 space-y-3">
            {activeTab === "content" && (
              <>
                {/* Sync Status Summary Strip */}
                {(resolved.overrideCount > 0 || resolved.brokenLinkCount > 0) && (
                  <div
                    className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <span style={{ color: "var(--text-secondary)" }}>
                      {resolved.overrideCount > 0 &&
                        `${resolved.overrideCount} local ${resolved.overrideCount === 1 ? "override" : "overrides"} active`}
                      {resolved.overrideCount > 0 &&
                        resolved.brokenLinkCount > 0 &&
                        " · "}
                      {resolved.brokenLinkCount > 0 &&
                        `${resolved.brokenLinkCount} detached piece(s)`}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenCareerBank}
                      className="font-semibold hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      Master Bank
                    </button>
                  </div>
                )}

                {/* Header Section Card */}
                <div
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => setHeaderExpanded((v) => !v)}
                        className="p-1 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        aria-label="Toggle header editor"
                      >
                        {headerExpanded ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </button>
                      <span className="text-xs font-bold uppercase tracking-wider">
                        Header & Identity
                      </span>
                      {resolved.header?.isOverridden && (
                        <span
                          className="text-[11px] font-medium"
                          style={{ color: "var(--accent)" }}
                        >
                          · Overridden
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (resolved.headerSection) {
                          updateSectionById(resolved.headerSection.id, (s) => ({
                            ...s,
                            visible: !s.visible,
                          }));
                        }
                      }}
                      className="p-1.5 rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                      title={
                        resolved.headerSection?.visible !== false
                          ? "Hide header"
                          : "Show header"
                      }
                    >
                      {resolved.headerSection?.visible !== false ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5 opacity-50" />
                      )}
                    </button>
                  </div>

                  {/* Header Variant Switcher */}
                  {bank.headers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {bank.headers.map((h) => {
                        const selected =
                          (resolved.headerSection?.headerVariantId ||
                            bank.defaultHeaderId) === h.id;
                        return (
                          <button
                            key={h.id}
                            type="button"
                            onClick={() => {
                              if (resolved.headerSection) {
                                updateSectionById(
                                  resolved.headerSection.id,
                                  (sec) => ({
                                    ...sec,
                                    headerVariantId: h.id,
                                  }),
                                );
                              } else {
                                onUpdateResume((prev) => ({
                                  ...prev,
                                  sections: [
                                    {
                                      id: createResumeUid("rsec"),
                                      kind: "header",
                                      heading: "Header",
                                      visible: true,
                                      headerVariantId: h.id,
                                      entries: [],
                                    },
                                    ...prev.sections,
                                  ],
                                }));
                              }
                            }}
                            className="px-2.5 py-1 rounded-md border text-[11px] font-medium cursor-pointer"
                            style={{
                              backgroundColor: selected
                                ? "var(--accent-soft)"
                                : "var(--bg-surface-subtle)",
                              borderColor: selected
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: selected
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {h.name}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {headerExpanded && resolved.header && (
                    <div
                      className="pt-2 border-t space-y-2"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: "var(--text-muted)" }}>
                          {resolved.header.isOverridden
                            ? "Using resume-specific header edits"
                            : `Live-linked to "${resolved.header.variantName}"`}
                        </span>
                        {resolved.header.isOverridden && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleResetHeaderOverride}
                              className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              <RotateCcw className="w-3 h-3" />
                              <span>Reset</span>
                            </button>
                            <button
                              type="button"
                              onClick={handlePushHeaderToMaster}
                              className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              <UploadCloud className="w-3 h-3" />
                              <span>Push to Master</span>
                            </button>
                          </div>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={resolved.header.fullName}
                          onChange={(e) =>
                            handleHeaderOverrideField("fullName", e.target.value)
                          }
                          placeholder="Full Name"
                          className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <input
                          type="text"
                          value={resolved.header.headline}
                          onChange={(e) =>
                            handleHeaderOverrideField("headline", e.target.value)
                          }
                          placeholder="Headline / Role"
                          className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <input
                          type="text"
                          value={resolved.header.email}
                          onChange={(e) =>
                            handleHeaderOverrideField("email", e.target.value)
                          }
                          placeholder="Email"
                          className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <input
                          type="text"
                          value={resolved.header.phone}
                          onChange={(e) =>
                            handleHeaderOverrideField("phone", e.target.value)
                          }
                          placeholder="Phone"
                          className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <input
                          type="text"
                          value={resolved.header.location}
                          onChange={(e) =>
                            handleHeaderOverrideField("location", e.target.value)
                          }
                          placeholder="Location"
                          className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <input
                          type="text"
                          value={resolved.header.website}
                          onChange={(e) =>
                            handleHeaderOverrideField("website", e.target.value)
                          }
                          placeholder="Website"
                          className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Body Sections */}
                {resolved.sections.map((resolvedSec, secIdx) => {
                  const sec = resolvedSec.section;
                  const matchingBankItems = bank.items.filter((it) => {
                    if (sec.kind === "custom") {
                      return (
                        it.kind === "custom" &&
                        (!sec.customSectionId ||
                          it.customSectionId === sec.customSectionId)
                      );
                    }
                    return it.kind === sec.kind;
                  });
                  const otherBankItems = bank.items.filter(
                    (it) => !matchingBankItems.some((m) => m.id === it.id),
                  );

                  return (
                    <div
                      key={sec.id}
                      ref={(el) => {
                        sectionDomRefs.current[sec.id] = el;
                      }}
                      draggable
                      onDragStart={() => setDragSectionIdx(secIdx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragSectionIdx !== null) {
                          reorderBodySections(dragSectionIdx, secIdx);
                          setDragSectionIdx(null);
                        }
                      }}
                      onDragEnd={() => setDragSectionIdx(null)}
                      className="rounded-xl border p-3 space-y-2.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                        opacity: sec.visible ? 1 : 0.72,
                      }}
                    >
                      {/* Section Header Row */}
                      <div className="flex items-center gap-1.5">
                        <span
                          className="cursor-grab p-1 text-[var(--text-muted)]"
                          title="Drag to reorder section"
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>

                        <input
                          type="text"
                          value={sec.heading}
                          onChange={(e) =>
                            updateSectionById(sec.id, (prev) => ({
                              ...prev,
                              heading: e.target.value,
                            }))
                          }
                          className="min-w-0 flex-1 bg-transparent border border-transparent focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface-subtle)] rounded px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider outline-none"
                          style={{ color: "var(--text-primary)" }}
                        />

                        {isTwoCol && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSectionById(sec.id, (prev) => ({
                                ...prev,
                                columnPlacement:
                                  prev.columnPlacement === "side"
                                    ? "main"
                                    : "side",
                              }))
                            }
                            className="h-6 px-2 rounded border text-[10px] font-semibold uppercase tracking-wider cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                            title="Switch column placement for Two-Column template"
                          >
                            {sec.columnPlacement === "side" ? "Side" : "Main"}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            reorderBodySections(secIdx, secIdx - 1)
                          }
                          disabled={secIdx === 0}
                          className="p-1 rounded hover:bg-[var(--bg-surface-subtle)] disabled:opacity-30 cursor-pointer"
                          aria-label="Move section up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            reorderBodySections(secIdx, secIdx + 1)
                          }
                          disabled={secIdx === resolved.sections.length - 1}
                          className="p-1 rounded hover:bg-[var(--bg-surface-subtle)] disabled:opacity-30 cursor-pointer"
                          aria-label="Move section down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            updateSectionById(sec.id, (prev) => ({
                              ...prev,
                              visible: !prev.visible,
                            }))
                          }
                          className="p-1 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                          title={sec.visible ? "Hide section" : "Show section"}
                        >
                          {sec.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5 opacity-50" />
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateResume((prev) => ({
                              ...prev,
                              sections: prev.sections.filter(
                                (s) => s.id !== sec.id,
                              ),
                            }))
                          }
                          className="p-1 rounded hover:bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                          title="Remove section from this resume (Career Bank stays intact)"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      {/* Section Entries */}
                      <div className="space-y-2">
                        {resolvedSec.entries.map((item, entryIdx) => {
                          const expanded = expandedEntryIds.has(item.entry.id);
                          const variants = item.bankItem?.variants ?? [];

                          return (
                            <div
                              key={item.entry.id}
                              draggable
                              onDragStart={(e) => {
                                e.stopPropagation();
                                setDragEntryInfo({
                                  sectionId: sec.id,
                                  index: entryIdx,
                                });
                              }}
                              onDragOver={(e) => e.preventDefault()}
                              onDrop={(e) => {
                                e.stopPropagation();
                                if (
                                  dragEntryInfo &&
                                  dragEntryInfo.sectionId === sec.id
                                ) {
                                  updateSectionById(sec.id, (prev) => ({
                                    ...prev,
                                    entries: reorderList(
                                      prev.entries,
                                      dragEntryInfo.index,
                                      entryIdx,
                                    ),
                                  }));
                                }
                                setDragEntryInfo(null);
                              }}
                              onDragEnd={() => setDragEntryInfo(null)}
                              className="rounded-lg border p-2.5 space-y-2"
                              style={{
                                backgroundColor: "var(--bg-surface-subtle)",
                                borderColor: item.isOverridden
                                  ? "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))"
                                  : "var(--border-subtle)",
                                opacity: item.entry.visible ? 1 : 0.65,
                              }}
                            >
                              {/* Entry Summary Row */}
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex items-start gap-1.5 min-w-0 flex-1">
                                  <span className="cursor-grab pt-0.5 text-[var(--text-muted)]">
                                    <GripVertical className="w-3.5 h-3.5" />
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleEntryExpanded(item.entry.id)
                                    }
                                    className="text-left min-w-0 flex-1 cursor-pointer"
                                  >
                                    <div className="text-xs font-semibold truncate">
                                      {item.title}
                                      {item.subtitle && (
                                        <span
                                          className="font-normal"
                                          style={{ color: "var(--text-muted)" }}
                                        >
                                          {" "}
                                          · {item.subtitle}
                                        </span>
                                      )}
                                    </div>
                                    <div
                                      className="text-[11px] truncate"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {item.isBroken ? (
                                        <span style={{ color: "var(--danger)" }}>
                                          Master piece removed (detached)
                                        </span>
                                      ) : item.isOverridden ? (
                                        <span style={{ color: "var(--accent)" }}>
                                          Local override · {item.variantName}
                                        </span>
                                      ) : (
                                        <span>
                                          Linked · {item.variantName}
                                          {item.dateText
                                            ? ` · ${item.dateText}`
                                            : ""}
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                </div>

                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSectionById(sec.id, (prev) => ({
                                        ...prev,
                                        entries: reorderList(
                                          prev.entries,
                                          entryIdx,
                                          entryIdx - 1,
                                        ),
                                      }))
                                    }
                                    disabled={entryIdx === 0}
                                    className="p-1 rounded hover:bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
                                    aria-label="Move entry up"
                                  >
                                    <ArrowUp className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSectionById(sec.id, (prev) => ({
                                        ...prev,
                                        entries: reorderList(
                                          prev.entries,
                                          entryIdx,
                                          entryIdx + 1,
                                        ),
                                      }))
                                    }
                                    disabled={
                                      entryIdx === resolvedSec.entries.length - 1
                                    }
                                    className="p-1 rounded hover:bg-[var(--bg-surface)] disabled:opacity-30 cursor-pointer"
                                    aria-label="Move entry down"
                                  >
                                    <ArrowDown className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateEntryById(
                                        sec.id,
                                        item.entry.id,
                                        (prev) => ({
                                          ...prev,
                                          visible: !prev.visible,
                                        }),
                                      )
                                    }
                                    className="p-1 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                    title={
                                      item.entry.visible
                                        ? "Hide entry"
                                        : "Show entry"
                                    }
                                  >
                                    {item.entry.visible ? (
                                      <Eye className="w-3.5 h-3.5" />
                                    ) : (
                                      <EyeOff className="w-3.5 h-3.5 opacity-50" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      toggleEntryExpanded(item.entry.id)
                                    }
                                    className="p-1 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                    title={expanded ? "Collapse" : "Edit & Sync"}
                                  >
                                    {expanded ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronRight className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateSectionById(sec.id, (prev) => ({
                                        ...prev,
                                        entries: prev.entries.filter(
                                          (e) => e.id !== item.entry.id,
                                        ),
                                      }))
                                    }
                                    className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                                    title="Unlink from this resume"
                                  >
                                    <Unlink className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {/* Inline Variant Switcher Pills (even when collapsed if >1 variant) */}
                              {variants.length > 1 && (
                                <div className="flex flex-wrap items-center gap-1 pl-5">
                                  {variants.map((v) => {
                                    const active = item.entry.variantId === v.id;
                                    return (
                                      <button
                                        key={v.id}
                                        type="button"
                                        onClick={() =>
                                          updateEntryById(
                                            sec.id,
                                            item.entry.id,
                                            (prev) => ({
                                              ...prev,
                                              variantId: v.id,
                                            }),
                                          )
                                        }
                                        className="px-2 py-0.5 rounded text-[10px] font-medium border cursor-pointer"
                                        style={{
                                          backgroundColor: active
                                            ? "var(--accent-soft)"
                                            : "var(--bg-surface)",
                                          borderColor: active
                                            ? "var(--accent)"
                                            : "var(--border-subtle)",
                                          color: active
                                            ? "var(--accent)"
                                            : "var(--text-secondary)",
                                        }}
                                      >
                                        {v.name}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Expanded Entry Override & Bullet Reordering */}
                              {expanded && (
                                <div
                                  className="pt-2 border-t space-y-2.5"
                                  style={{
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  {/* Sync / Push / Reset Bar */}
                                  {item.isOverridden && (
                                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                      <span style={{ color: "var(--accent)" }}>
                                        Local resume override active
                                      </span>
                                      <div className="flex items-center gap-2">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleResetEntryOverride(
                                              sec.id,
                                              item.entry.id,
                                            )
                                          }
                                          className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer"
                                          style={{
                                            color: "var(--text-secondary)",
                                          }}
                                        >
                                          <RotateCcw className="w-3 h-3" />
                                          <span>Reset to Master</span>
                                        </button>
                                        {!item.isBroken && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handlePushEntryOverrideToMaster(
                                                sec.id,
                                                item,
                                              )
                                            }
                                            className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
                                            style={{ color: "var(--accent)" }}
                                          >
                                            <UploadCloud className="w-3 h-3" />
                                            <span>Push to Master Variant</span>
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  )}

                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <input
                                      type="text"
                                      value={item.title}
                                      onChange={(e) =>
                                        handleSetEntryOverrideField(
                                          sec.id,
                                          item.entry.id,
                                          { title: e.target.value },
                                        )
                                      }
                                      placeholder="Title / Role"
                                      className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    />
                                    <input
                                      type="text"
                                      value={item.subtitle}
                                      onChange={(e) =>
                                        handleSetEntryOverrideField(
                                          sec.id,
                                          item.entry.id,
                                          { subtitle: e.target.value },
                                        )
                                      }
                                      placeholder="Company / Organization"
                                      className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    />
                                    <input
                                      type="text"
                                      value={item.location}
                                      onChange={(e) =>
                                        handleSetEntryOverrideField(
                                          sec.id,
                                          item.entry.id,
                                          { location: e.target.value },
                                        )
                                      }
                                      placeholder="Location"
                                      className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    />
                                    <input
                                      type="text"
                                      value={item.dateText}
                                      onChange={(e) =>
                                        handleSetEntryOverrideField(
                                          sec.id,
                                          item.entry.id,
                                          { dateText: e.target.value },
                                        )
                                      }
                                      placeholder="Date range"
                                      className="h-8 px-2.5 rounded-lg border text-xs outline-none"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    />
                                  </div>

                                  <textarea
                                    rows={2}
                                    value={item.summary}
                                    onChange={(e) =>
                                      handleSetEntryOverrideField(
                                        sec.id,
                                        item.entry.id,
                                        { summary: e.target.value },
                                      )
                                    }
                                    placeholder="Summary paragraph (optional)"
                                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none resize-y"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />

                                  {/* Bullets */}
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span
                                        className="text-[11px] font-semibold"
                                        style={{ color: "var(--text-muted)" }}
                                      >
                                        Bullets (drag to reorder · eye to hide)
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleUpdateBulletsOverride(
                                            sec.id,
                                            item,
                                            [
                                              ...item.bullets,
                                              {
                                                id: createResumeUid("blt"),
                                                text: "",
                                              },
                                            ],
                                          )
                                        }
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                                        style={{ color: "var(--accent)" }}
                                      >
                                        <Plus className="w-3 h-3" />
                                        <span>Add bullet</span>
                                      </button>
                                    </div>

                                    {item.bullets.map((b, bIdx) => {
                                      const hidden = item.hiddenBulletIds.has(
                                        b.id,
                                      );
                                      return (
                                        <div
                                          key={b.id}
                                          draggable
                                          onDragStart={(e) => {
                                            e.stopPropagation();
                                            setDragBulletInfo({
                                              entryId: item.entry.id,
                                              index: bIdx,
                                            });
                                          }}
                                          onDragOver={(e) => e.preventDefault()}
                                          onDrop={(e) => {
                                            e.stopPropagation();
                                            if (
                                              dragBulletInfo &&
                                              dragBulletInfo.entryId ===
                                                item.entry.id
                                            ) {
                                              handleUpdateBulletsOverride(
                                                sec.id,
                                                item,
                                                reorderList(
                                                  item.bullets,
                                                  dragBulletInfo.index,
                                                  bIdx,
                                                ),
                                              );
                                            }
                                            setDragBulletInfo(null);
                                          }}
                                          onDragEnd={() =>
                                            setDragBulletInfo(null)
                                          }
                                          className="flex items-start gap-1"
                                          style={{ opacity: hidden ? 0.45 : 1 }}
                                        >
                                          <span className="cursor-grab pt-1.5 text-[var(--text-muted)]">
                                            <GripVertical className="w-3 h-3" />
                                          </span>
                                          <textarea
                                            rows={2}
                                            value={b.text}
                                            onChange={(e) =>
                                              handleUpdateBulletsOverride(
                                                sec.id,
                                                item,
                                                item.bullets.map((x) =>
                                                  x.id === b.id
                                                    ? {
                                                        ...x,
                                                        text: e.target.value,
                                                      }
                                                    : x,
                                                ),
                                              )
                                            }
                                            placeholder="Impact bullet..."
                                            className="flex-1 px-2 py-1 rounded-md border text-xs outline-none resize-y"
                                            style={{
                                              backgroundColor:
                                                "var(--bg-surface)",
                                              borderColor:
                                                "var(--border-subtle)",
                                            }}
                                          />
                                          <div className="flex flex-col gap-0.5 pt-0.5">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleToggleBulletVisible(
                                                  sec.id,
                                                  item,
                                                  b.id,
                                                )
                                              }
                                              className="p-1 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                                              title={
                                                hidden
                                                  ? "Show bullet"
                                                  : "Hide bullet on this resume"
                                              }
                                            >
                                              {hidden ? (
                                                <EyeOff className="w-3 h-3" />
                                              ) : (
                                                <Eye className="w-3 h-3" />
                                              )}
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleUpdateBulletsOverride(
                                                  sec.id,
                                                  item,
                                                  item.bullets.filter(
                                                    (x) => x.id !== b.id,
                                                  ),
                                                )
                                              }
                                              className="p-1 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                                              title="Delete bullet from override"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>

                                  {/* Tags / Skills override */}
                                  <div>
                                    <label
                                      className="block text-[11px] font-semibold mb-1"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      Skills / Tags (comma-separated)
                                    </label>
                                    <input
                                      type="text"
                                      value={item.tags.join(", ")}
                                      onChange={(e) =>
                                        handleSetEntryOverrideField(
                                          sec.id,
                                          item.entry.id,
                                          {
                                            tags: e.target.value
                                              .split(",")
                                              .map((s) => s.trim())
                                              .filter(Boolean),
                                          },
                                        )
                                      }
                                      placeholder="TypeScript, React, Systems"
                                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Link Existing Piece or Create New Piece inside Section */}
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            setNewPieceSectionId(null);
                            setLinkingSectionId((cur) =>
                              cur === sec.id ? null : sec.id,
                            );
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Link Career Piece</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setLinkingSectionId(null);
                            setNewPieceSectionId((cur) =>
                              cur === sec.id ? null : sec.id,
                            );
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium cursor-pointer"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>New Piece</span>
                        </button>
                      </div>

                      {/* Link Bank Piece Picker */}
                      {linkingSectionId === sec.id && (
                        <div
                          className="rounded-lg border p-2.5 space-y-2"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-strong)",
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold">
                              Select from Master Career Bank
                            </span>
                            <button
                              type="button"
                              onClick={() => setLinkingSectionId(null)}
                              className="p-0.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          {matchingBankItems.length === 0 &&
                          otherBankItems.length === 0 ? (
                            <p
                              className="text-xs"
                              style={{ color: "var(--text-muted)" }}
                            >
                              No pieces in Career Bank yet. Click &ldquo;New
                              Piece&rdquo; to create one.
                            </p>
                          ) : (
                            <div className="max-h-44 overflow-y-auto space-y-1">
                              {matchingBankItems.map((bi) => (
                                <button
                                  key={bi.id}
                                  type="button"
                                  onClick={() => handleLinkBankItem(sec.id, bi)}
                                  className="w-full text-left px-2.5 py-1.5 rounded-md border text-xs hover:bg-[var(--bg-surface)] cursor-pointer flex items-center justify-between gap-2"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  <span className="truncate font-medium">
                                    {bi.title}
                                    {bi.subtitle ? ` · ${bi.subtitle}` : ""}
                                  </span>
                                  <span
                                    className="text-[10px] shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {bi.variants.length} var
                                  </span>
                                </button>
                              ))}
                              {otherBankItems.length > 0 && (
                                <div
                                  className="pt-1.5 text-[10px] font-semibold uppercase tracking-wider"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  Other Bank Pieces
                                </div>
                              )}
                              {otherBankItems.map((bi) => (
                                <button
                                  key={bi.id}
                                  type="button"
                                  onClick={() => handleLinkBankItem(sec.id, bi)}
                                  className="w-full text-left px-2.5 py-1.5 rounded-md border text-xs hover:bg-[var(--bg-surface)] cursor-pointer flex items-center justify-between gap-2"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                >
                                  <span className="truncate">
                                    {bi.title}
                                    {bi.subtitle ? ` · ${bi.subtitle}` : ""}
                                  </span>
                                  <span
                                    className="text-[10px] shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {bi.kind}
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Quick Inline Create Bank Piece */}
                      {newPieceSectionId === sec.id && (
                        <div
                          className="rounded-lg border p-2.5 space-y-2"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-strong)",
                          }}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-semibold">
                              Create & Link New Piece
                            </span>
                            <button
                              type="button"
                              onClick={() => setNewPieceSectionId(null)}
                              className="p-0.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                          <input
                            type="text"
                            value={newPieceTitle}
                            onChange={(e) => setNewPieceTitle(e.target.value)}
                            placeholder="Title (e.g. Staff Engineer)"
                            className="w-full h-8 px-2.5 rounded-md border text-xs outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={newPieceSubtitle}
                              onChange={(e) =>
                                setNewPieceSubtitle(e.target.value)
                              }
                              placeholder="Company / Subhead"
                              className="h-8 px-2.5 rounded-md border text-xs outline-none"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            />
                            <input
                              type="text"
                              value={newPieceDate}
                              onChange={(e) => setNewPieceDate(e.target.value)}
                              placeholder="Dates (e.g. 2023—Now)"
                              className="h-8 px-2.5 rounded-md border text-xs outline-none"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleCreateCustomPieceInline(sec)}
                            disabled={!newPieceTitle.trim()}
                            className="h-7 px-3 rounded-md text-xs font-semibold disabled:opacity-40 cursor-pointer"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            Save to Bank & Link
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* + Add Section Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setAddSectionOpen((v) => !v)}
                    className="w-full h-9 rounded-xl border border-dashed text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--bg-surface)] cursor-pointer"
                    style={{
                      borderColor: "var(--border-strong)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Resume Section</span>
                  </button>

                  {addSectionOpen && (
                    <div
                      className="mt-2 rounded-xl border p-2.5 grid grid-cols-2 gap-1.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-strong)",
                      }}
                    >
                      {STANDARD_ADDABLE_SECTIONS.map((sec) => (
                        <button
                          key={sec.kind}
                          type="button"
                          onClick={() => handleAddSection(sec.kind)}
                          className="h-8 px-2.5 rounded-lg border text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-primary)",
                          }}
                        >
                          + {sec.label}
                        </button>
                      ))}
                      {bank.customSections.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => handleAddSection("custom", c)}
                          className="h-8 px-2.5 rounded-lg border text-xs font-medium text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--accent)",
                          }}
                        >
                          + {c.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}

            {activeTab === "design" && (
              <div className="space-y-4">
                {/* 4 Visual Templates */}
                <div
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="text-xs font-bold uppercase tracking-wider">
                    Visual Template
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {RESUME_TEMPLATE_OPTIONS.map((tpl) => {
                      const active = resume.style.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => updateStyle({ templateId: tpl.id })}
                          className="p-2.5 rounded-xl border text-left transition-colors cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-surface-subtle)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-xs font-semibold"
                              style={{
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-primary)",
                              }}
                            >
                              {tpl.label}
                            </span>
                            {active && (
                              <Check
                                className="w-3.5 h-3.5"
                                style={{ color: "var(--accent)" }}
                              />
                            )}
                          </div>
                          <p
                            className="text-[11px] mt-0.5 leading-snug"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {tpl.tagline}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Paper, Header Alignment & Accent Color */}
                <div
                  className="rounded-xl border p-3 space-y-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label
                        className="block text-[11px] font-semibold mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Paper Size
                      </label>
                      <div className="grid grid-cols-2 gap-1">
                        {(["a4", "letter"] as const).map((sz) => (
                          <button
                            key={sz}
                            type="button"
                            onClick={() => updateStyle({ paperSize: sz })}
                            className="h-8 rounded-lg border text-xs font-semibold uppercase cursor-pointer"
                            style={{
                              backgroundColor:
                                resume.style.paperSize === sz
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface-subtle)",
                              borderColor:
                                resume.style.paperSize === sz
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                              color:
                                resume.style.paperSize === sz
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            {sz}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label
                        className="block text-[11px] font-semibold mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Header Alignment
                      </label>
                      <div className="grid grid-cols-2 gap-1">
                        {(["left", "center"] as const).map((align) => (
                          <button
                            key={align}
                            type="button"
                            onClick={() => updateStyle({ headerAlign: align })}
                            className="h-8 rounded-lg border text-xs font-semibold capitalize cursor-pointer"
                            style={{
                              backgroundColor:
                                (resume.style.headerAlign ?? "left") === align
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface-subtle)",
                              borderColor:
                                (resume.style.headerAlign ?? "left") === align
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                              color:
                                (resume.style.headerAlign ?? "left") === align
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            {align}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      className="block text-[11px] font-semibold mb-1.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Accent Color
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      {RESUME_ACCENT_SWATCHES.map((swatch) => {
                        const selected =
                          resume.style.accentColor.toLowerCase() ===
                          swatch.toLowerCase();
                        return (
                          <button
                            key={swatch}
                            type="button"
                            onClick={() => updateStyle({ accentColor: swatch })}
                            className="w-6 h-6 rounded-full border transition-transform cursor-pointer"
                            style={{
                              backgroundColor: swatch,
                              borderColor: selected
                                ? "var(--text-primary)"
                                : "transparent",
                              transform: selected ? "scale(1.12)" : "scale(1)",
                            }}
                            aria-label={`Select accent color ${swatch}`}
                          />
                        );
                      })}
                      <input
                        type="color"
                        value={resume.style.accentColor}
                        onChange={(e) =>
                          updateStyle({ accentColor: e.target.value })
                        }
                        className="w-7 h-7 rounded cursor-pointer border-0 bg-transparent p-0"
                        aria-label="Custom accent color"
                      />
                    </div>
                  </div>
                </div>

                {/* Typography & Density Sliders */}
                <div
                  className="rounded-xl border p-3 space-y-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div>
                    <label
                      className="block text-[11px] font-semibold mb-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Font Family
                    </label>
                    <select
                      value={resume.style.fontFamily}
                      onChange={(e) =>
                        updateStyle({
                          fontFamily: e.target.value as ResumeFontId,
                        })
                      }
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {RESUME_FONT_OPTIONS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    <div>
                      <div className="flex justify-between mb-1">
                        <span style={{ color: "var(--text-secondary)" }}>
                          Font Size
                        </span>
                        <span className="font-mono tabular-nums">
                          {resume.style.fontSizePt}pt
                        </span>
                      </div>
                      <input
                        type="range"
                        min={8.5}
                        max={12.5}
                        step={0.5}
                        value={resume.style.fontSizePt}
                        onChange={(e) =>
                          updateStyle({ fontSizePt: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--accent)]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span style={{ color: "var(--text-secondary)" }}>
                          Line Height
                        </span>
                        <span className="font-mono tabular-nums">
                          {resume.style.lineHeight.toFixed(2)}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1.1}
                        max={1.75}
                        step={0.04}
                        value={resume.style.lineHeight}
                        onChange={(e) =>
                          updateStyle({ lineHeight: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--accent)]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span style={{ color: "var(--text-secondary)" }}>
                          Page Margin
                        </span>
                        <span className="font-mono tabular-nums">
                          {resume.style.marginMm}mm
                        </span>
                      </div>
                      <input
                        type="range"
                        min={8}
                        max={22}
                        step={1}
                        value={resume.style.marginMm}
                        onChange={(e) =>
                          updateStyle({ marginMm: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--accent)]"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between mb-1">
                        <span style={{ color: "var(--text-secondary)" }}>
                          Section Gap
                        </span>
                        <span className="font-mono tabular-nums">
                          {resume.style.sectionGapPx}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={6}
                        max={24}
                        step={1}
                        value={resume.style.sectionGapPx}
                        onChange={(e) =>
                          updateStyle({ sectionGapPx: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--accent)]"
                      />
                    </div>
                  </div>
                </div>

                {/* One-Click Page Fit Compression */}
                <div
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Page Fit Assistant
                    </span>
                    <span
                      className="text-xs font-mono tabular-nums"
                      style={{
                        color:
                          measuredPageCount > 1
                            ? "var(--warning)"
                            : "var(--success)",
                      }}
                    >
                      {measuredPageCount}{" "}
                      {measuredPageCount === 1 ? "page" : "pages"}
                      {overflowPx > 0 ? ` (+${overflowPx}px)` : " (clean)"}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOneClickFit(1)}
                      className="h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>Compress to 1 Page</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOneClickFit(2)}
                      className="h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <Minimize2 className="w-3.5 h-3.5" />
                      <span>Fit 2 Pages</span>
                    </button>
                    {fitUndoStyle && (
                      <button
                        type="button"
                        onClick={handleUndoFit}
                        className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          borderColor: "var(--accent)",
                          color: "var(--accent)",
                        }}
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Undo Fit</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Custom Shelf Cover Art (Local IndexedDB Only) */}
                <div
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wider">
                        Custom Shelf Cover
                      </div>
                      <p
                        className="text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Optional cover art for Book-Card & List shelves (stored
                        locally on this device)
                      </p>
                    </div>
                    {customCoverDataUrl && (
                      <img
                        src={customCoverDataUrl}
                        alt="Custom cover preview"
                        className="w-10 h-14 object-cover rounded border shrink-0"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    )}
                  </div>

                  <input
                    ref={coverInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handlePickCoverImage(e.target.files?.[0] ?? null);
                      e.target.value = "";
                    }}
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => coverInputRef.current?.click()}
                      className="h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>
                        {customCoverDataUrl ? "Replace Cover" : "Upload Cover"}
                      </span>
                    </button>
                    {customCoverDataUrl && (
                      <button
                        type="button"
                        onClick={() => void onDeleteCustomCover()}
                        className="h-8 px-2.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--danger)",
                        }}
                      >
                        Reset to Live Mini-Preview
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "job" && (
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      className="block text-[11px] font-semibold mb-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Target Role
                    </label>
                    <input
                      type="text"
                      value={resume.targetRole}
                      onChange={(e) =>
                        onUpdateResume({ targetRole: e.target.value })
                      }
                      placeholder="e.g. Staff Product Engineer"
                      className="w-full h-9 px-3 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  </div>
                  <div>
                    <label
                      className="block text-[11px] font-semibold mb-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Company Name
                    </label>
                    <input
                      type="text"
                      value={resume.companyName}
                      onChange={(e) =>
                        onUpdateResume({ companyName: e.target.value })
                      }
                      placeholder="e.g. Stripe"
                      className="w-full h-9 px-3 rounded-lg border text-xs outline-none"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      className="block text-[11px] font-semibold mb-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Application Status
                    </label>
                    <select
                      value={resume.status}
                      onChange={(e) =>
                        onUpdateResume({
                          status: e.target.value as ResumeStatus,
                        })
                      }
                      className="w-full h-9 px-3 rounded-lg border text-xs outline-none cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {RESUME_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      className="block text-[11px] font-semibold mb-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Job Posting URL
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={resume.jobUrl ?? ""}
                        onChange={(e) =>
                          onUpdateResume({ jobUrl: e.target.value })
                        }
                        placeholder="https://..."
                        className="min-w-0 flex-1 h-9 px-3 rounded-lg border text-xs outline-none"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                      {resume.jobUrl &&
                        /^https?:\/\//i.test(resume.jobUrl.trim()) && (
                          <a
                            href={resume.jobUrl.trim()}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="h-9 w-9 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)]"
                            style={{ borderColor: "var(--border-subtle)" }}
                            title="Open job posting"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        )}
                    </div>
                  </div>
                </div>

                <div>
                  <label
                    className="block text-[11px] font-semibold mb-1"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Tailored Cover Note / Interview Prep
                  </label>
                  <textarea
                    rows={5}
                    value={resume.coverNote ?? ""}
                    onChange={(e) =>
                      onUpdateResume({ coverNote: e.target.value })
                    }
                    placeholder="Key requirements from the job description, referral contact, or tailored talking points..."
                    className="w-full px-3 py-2 rounded-lg border text-xs outline-none resize-y"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </div>

                <div
                  className="pt-2 border-t flex items-center justify-between"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <span
                    className="text-xs"
                    style={{ color: "var(--text-secondary)" }}
                  >
                    {resume.archived
                      ? "This resume is archived on the shelf."
                      : "Active on main Resumes shelf."}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateResume({ archived: !resume.archived })
                    }
                    className="h-8 px-3 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {resume.archived ? (
                      <>
                        <ArchiveRestore className="w-3.5 h-3.5" />
                        <span>Restore from Archive</span>
                      </>
                    ) : (
                      <>
                        <Archive className="w-3.5 h-3.5" />
                        <span>Archive Application</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {activeTab === "snapshots" && (
              <div className="space-y-3">
                <form
                  onSubmit={handleSaveSnapshot}
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="text-xs font-bold uppercase tracking-wider">
                    Create Named Snapshot
                  </div>
                  <input
                    type="text"
                    value={snapshotName}
                    onChange={(e) => setSnapshotName(e.target.value)}
                    placeholder={`e.g. Submitted v${resume.snapshots.length + 1}`}
                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <input
                    type="text"
                    value={snapshotNote}
                    onChange={(e) => setSnapshotNote(e.target.value)}
                    placeholder="Optional note (what changed?)"
                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <button
                    type="submit"
                    className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>Save Snapshot</span>
                  </button>
                </form>

                {resume.snapshots.length === 0 ? (
                  <div
                    className="rounded-xl border p-6 text-center text-xs"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    No snapshots saved yet. Save a milestone before big edits or
                    submissions.
                  </div>
                ) : (
                  <div className="space-y-2">
                    {resume.snapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="rounded-xl border p-3 flex items-start justify-between gap-2"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">
                            {snap.name}
                          </div>
                          <div
                            className="text-[11px] font-mono tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {new Date(snap.createdAt).toLocaleString()} ·{" "}
                            {snap.style.templateId}
                          </div>
                          {snap.note && (
                            <p
                              className="text-xs mt-1"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {snap.note}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleRestoreSnapshot(snap.id)}
                            className="h-7 px-2.5 rounded-lg border text-xs font-semibold hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--accent)",
                            }}
                          >
                            Restore
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSnapshot(snap.id)}
                            className="h-7 w-7 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                            aria-label="Delete snapshot"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>

        {/* Right Live Paper Preview Desk */}
        <section
          className={`min-h-0 flex-1 flex-col overflow-hidden ${
            mobilePane === "preview" ? "flex" : "hidden"
          } lg:flex`}
          style={{
            backgroundColor:
              "color-mix(in srgb, var(--bg-canvas) 88%, var(--border-subtle) 12%)",
          }}
        >
          {/* Preview Toolbar */}
          <div
            className="shrink-0 px-3 sm:px-4 py-2 border-b flex items-center justify-between gap-2"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-1.5 text-xs">
              <span
                className="font-semibold"
                style={{ color: "var(--text-secondary)" }}
              >
                {paper.label}
              </span>
              {overflowPx > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium"
                  style={{ color: "var(--warning)" }}
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>Overflows onto page {measuredPageCount}</span>
                </span>
              )}
            </div>

            <div
              className="flex items-center p-0.5 rounded-lg border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              {(
                [
                  { id: "fit", label: "Fit" },
                  { id: "75", label: "75%" },
                  { id: "100", label: "100%" },
                ] as const
              ).map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => setZoomMode(z.id)}
                  className="h-6 px-2 rounded-md text-[11px] font-mono tabular-nums font-medium cursor-pointer"
                  style={{
                    backgroundColor:
                      zoomMode === z.id ? "var(--bg-surface)" : "transparent",
                    color:
                      zoomMode === z.id
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                  }}
                >
                  {z.label}
                </button>
              ))}
            </div>
          </div>

          {/* Scaled Paper Viewport */}
          <div
            ref={previewViewportRef}
            className="flex-1 min-h-0 overflow-auto p-4 sm:p-6 flex justify-center items-start"
          >
            <div
              style={{
                width: `${paper.width * previewScale}px`,
                height: `${Math.max(paper.height, measuredHeightPx || paper.height) * previewScale}px`,
                position: "relative",
              }}
            >
              <div
                style={{
                  transform: `scale(${previewScale})`,
                  transformOrigin: "top left",
                  width: `${paper.width}px`,
                }}
              >
                <ResumePaperCanvas
                  resume={resume}
                  bank={bank}
                  showPageBreaks
                  onMeasureHeight={(h, pages) => {
                    setMeasuredHeightPx(h);
                    setMeasuredPageCount(pages);
                  }}
                />
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Mobile Section Jump Drawer */}
      {sectionDrawerOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-black/45"
          onClick={() => setSectionDrawerOpen(false)}
        >
          <div
            className="rounded-t-2xl border-t p-4 pb-safe max-h-[70dvh] overflow-y-auto space-y-2"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs font-bold uppercase tracking-wider">
                Jump to Section
              </span>
              <button
                type="button"
                onClick={() => setSectionDrawerOpen(false)}
                className="p-1 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {bodySections.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => scrollToSection(s.id)}
                className="w-full h-10 px-3 rounded-xl border text-left text-xs font-semibold flex items-center justify-between cursor-pointer"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="truncate">{s.heading}</span>
                <span
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {s.entries.length}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
