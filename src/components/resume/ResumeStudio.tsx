import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Columns2,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileCode2,
  GripVertical,
  History,
  Home,
  Layers,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react";
import type {
  ResumeBankItem,
  ResumeBankItemKind,
  ResumeBulletItem,
  ResumeCareerBank,
  ResumeEntryOverride,
  ResumeFontId,
  ResumeHeaderOverride,
  ResumePaperSize,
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
  computeOneClickPageFit,
  createResumeSnapshot,
  createResumeUid,
  formatResumeCompactTime,
  isTwoColumnResumeTemplate,
  PAPER_DIMENSIONS_PX,
  resolveResumeData,
  RESUME_ACCENT_SWATCHES,
  RESUME_FONT_OPTIONS,
  RESUME_STATUS_MAP,
  RESUME_STATUS_OPTIONS,
  RESUME_TEMPLATE_OPTIONS,
  SECTION_KIND_DEFAULT_COLUMN,
  structuredCloneSafe,
} from "../../lib/resumeUtils";
import {
  downloadTextFile,
  formatResumeAsMarkdown,
} from "../../lib/resumeImportExport";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import {
  ResumePaperCanvas,
  type ResumeCanvasTarget,
} from "./ResumePaperCanvas";

interface ResumeStudioProps {
  resume: ResumeRecord;
  bank: ResumeCareerBank;
  onUpdateResume: (
    updater: Partial<ResumeRecord> | ((prev: ResumeRecord) => ResumeRecord),
  ) => void;
  onUpdateBank: (updater: (prev: ResumeCareerBank) => ResumeCareerBank) => void;
  onBackToShelf: () => void;
  onOpenCareerBank: () => void;
  onPrintResume: (resume: ResumeRecord) => void;
  onDuplicateResume: (resumeId: string) => void;
  onToast: (message: string, tone?: "success" | "error" | "neutral") => void;
}

type StudioTab = "content" | "style";
type MobileStudioTab = "pieces" | "edit" | "preview";
type ZoomMode = "fit" | "75" | "100";

const ORDERED_KINDS: ResumeBankItemKind[] = [
  "summary",
  "experience",
  "projects",
  "skills",
  "education",
  "certifications",
  "awards",
  "links",
  "custom",
];

function reorderArr<T>(arr: T[], from: number, to: number): T[] {
  if (
    from === to ||
    from < 0 ||
    to < 0 ||
    from >= arr.length ||
    to >= arr.length
  ) {
    return arr;
  }
  const next = [...arr];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

export const ResumeStudio: React.FC<ResumeStudioProps> = ({
  resume,
  bank,
  onUpdateResume,
  onUpdateBank,
  onBackToShelf,
  onOpenCareerBank,
  onPrintResume,
  onDuplicateResume,
  onToast,
}) => {
  const [centerTab, setCenterTab] = useState<StudioTab>("content");
  const [mobileTab, setMobileTab] = useState<MobileStudioTab>("edit");
  const [pickerOpen, setPickerOpen] = useState(true);
  const [pickerSearch, setPickerSearch] = useState("");
  const [pickerKind, setPickerKind] = useState<ResumeBankItemKind | "all">(
    "all",
  );

  // Collapsible sections in Content Editor
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(
    () => new Set(),
  );
  const [selectedTarget, setSelectedTarget] =
    useState<ResumeCanvasTarget | null>(null);
  const [dragSectionId, setDragSectionId] = useState<string | null>(null);

  // Header & Top bar popovers/drawers
  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [snapshotName, setSnapshotName] = useState("");
  const [snapshotNote, setSnapshotNote] = useState("");

  // Inline modal to add a new Bank piece straight from Studio
  const [newPieceModalOpen, setNewPieceModalOpen] = useState(false);
  const [newPieceKind, setNewPieceKind] =
    useState<Exclude<ResumeBankItemKind, "custom">>("experience");
  const [newPieceTitle, setNewPieceTitle] = useState("");
  const [newPieceSubtitle, setNewPieceSubtitle] = useState("");
  const [newPieceDate, setNewPieceDate] = useState("");
  const [newPieceSummary, setNewPieceSummary] = useState("");
  const [newPieceBulletsRaw, setNewPieceBulletsRaw] = useState("");

  // Custom section creator inline in Content Editor
  const [addingCustomSec, setAddingCustomSec] = useState(false);
  const [customSecLabel, setCustomSecLabel] = useState("");

  // Live Paper Preview state
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");
  const [showPageBreaks, setShowPageBreaks] = useState(true);
  const [measuredHeightPx, setMeasuredHeightPx] = useState(0);
  const [pageCount, setPageCount] = useState(1);
  const previewWrapRef = useRef<HTMLDivElement | null>(null);
  const [fitScale, setFitScale] = useState(0.56);

  // Refs for scroll-to-focus when clicking on live paper
  const entryRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const headerBlockRef = useRef<HTMLDivElement | null>(null);

  useBackHandler(historyOpen, BACK_PRIORITY.SHEET, () =>
    setHistoryOpen(false),
  );
  useBackHandler(newPieceModalOpen, BACK_PRIORITY.MODAL, () =>
    setNewPieceModalOpen(false),
  );

  const resolved = useMemo(
    () => resolveResumeData(resume, bank),
    [resume, bank],
  );

  const isTwoCol = isTwoColumnResumeTemplate(resume.style.templateId);

  // Measure right preview pane width for Fit zoom
  useEffect(() => {
    const el = previewWrapRef.current;
    if (!el) return;
    const paper =
      PAPER_DIMENSIONS_PX[resume.style.paperSize] ?? PAPER_DIMENSIONS_PX.a4;
    const recalc = () => {
      const availW = Math.max(240, el.clientWidth - 36);
      setFitScale(Math.min(0.95, Math.max(0.28, availW / paper.width)));
    };
    recalc();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(recalc);
    ro.observe(el);
    return () => ro.disconnect();
  }, [resume.style.paperSize, pickerOpen, mobileTab]);

  // Close top menus on outside click / Esc
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setStatusMenuOpen(false);
        setExportMenuOpen(false);
      }
    };
    const handleClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t?.closest("[data-studio-menu]")) {
        setStatusMenuOpen(false);
        setExportMenuOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    window.addEventListener("mousedown", handleClick);
    return () => {
      window.removeEventListener("keydown", handleKey);
      window.removeEventListener("mousedown", handleClick);
    };
  }, []);

  // Map bankItemId -> { sectionId, entry } for quick checklist lookups
  const linkedEntryMap = useMemo(() => {
    const map = new Map<
      string,
      { sectionId: string; entry: ResumeSectionEntry }
    >();
    for (const sec of resume.sections) {
      for (const ent of sec.entries) {
        if (!map.has(ent.bankItemId)) {
          map.set(ent.bankItemId, { sectionId: sec.id, entry: ent });
        }
      }
    }
    return map;
  }, [resume.sections]);

  const groupedBankItems = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    const groups: Array<{
      kind: ResumeBankItemKind;
      label: string;
      items: ResumeBankItem[];
    }> = [];
    for (const kind of ORDERED_KINDS) {
      if (pickerKind !== "all" && pickerKind !== kind) continue;
      const items = bank.items.filter((it) => {
        if (it.kind !== kind) return false;
        if (!q) return true;
        return (
          it.title.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q)
        );
      });
      if (items.length > 0) {
        groups.push({
          kind,
          label: BANK_KIND_META[kind].pluralLabel,
          items,
        });
      }
    }
    return groups;
  }, [bank.items, pickerSearch, pickerKind]);

  // Toggle a Bank piece in/out of this resume (one-click checklist)
  const toggleBankItemInResume = (item: ResumeBankItem) => {
    const existing = linkedEntryMap.get(item.id);
    if (existing) {
      onUpdateResume((prev) => ({
        ...prev,
        sections: prev.sections.map((sec) =>
          sec.id === existing.sectionId
            ? {
                ...sec,
                entries: sec.entries.filter(
                  (e) => e.bankItemId !== item.id,
                ),
              }
            : sec,
        ),
      }));
      return;
    }

    const newEntry = buildResumeEntryFromBankItem(item);
    onUpdateResume((prev) => {
      const matchIdx = prev.sections.findIndex((s) =>
        item.kind === "custom"
          ? s.kind === "custom" && s.customSectionId === item.customSectionId
          : s.kind === item.kind,
      );
      if (matchIdx >= 0) {
        const nextSections = prev.sections.map((s, idx) =>
          idx === matchIdx
            ? { ...s, visible: true, entries: [...s.entries, newEntry] }
            : s,
        );
        return { ...prev, sections: nextSections };
      }

      const customHeading =
        item.kind === "custom"
          ? bank.customSections.find((c) => c.id === item.customSectionId)
              ?.label || "Custom"
          : BANK_KIND_META[item.kind].defaultHeading;

      const createdSec: ResumeSectionInstance = {
        id: createResumeUid("rsec"),
        kind: item.kind,
        ...(item.customSectionId
          ? { customSectionId: item.customSectionId }
          : {}),
        heading: customHeading,
        visible: true,
        columnPlacement: SECTION_KIND_DEFAULT_COLUMN[item.kind],
        entries: [newEntry],
      };
      return { ...prev, sections: [...prev.sections, createdSec] };
    });
  };

  const updateStyle = (patch: Partial<ResumeStyleConfig>) => {
    onUpdateResume((prev) => ({
      ...prev,
      style: { ...prev.style, ...patch },
    }));
  };

  const updateSection = (
    sectionId: string,
    updater: (sec: ResumeSectionInstance) => ResumeSectionInstance,
  ) => {
    onUpdateResume((prev) => ({
      ...prev,
      sections: prev.sections.map((s) =>
        s.id === sectionId ? updater(s) : s,
      ),
    }));
  };

  const updateEntry = (
    sectionId: string,
    entryId: string,
    updater: (entry: ResumeSectionEntry) => ResumeSectionEntry,
  ) => {
    updateSection(sectionId, (sec) => ({
      ...sec,
      entries: sec.entries.map((e) => (e.id === entryId ? updater(e) : e)),
    }));
  };

  const patchEntryOverride = (
    sectionId: string,
    entryId: string,
    patch: Partial<ResumeEntryOverride>,
  ) => {
    updateEntry(sectionId, entryId, (entry) => ({
      ...entry,
      override: { ...(entry.override ?? {}), ...patch },
    }));
  };

  const pushEntryOverrideToBank = (sectionId: string, entryId: string) => {
    const resolvedSec = resolved.sections.find(
      (s) => s.section.id === sectionId,
    );
    const resolvedEnt = resolvedSec?.entries.find(
      (e) => e.entry.id === entryId,
    );
    if (!resolvedEnt || !resolvedEnt.bankItem) {
      onToast("Cannot push detached entry to Bank", "error");
      return;
    }

    const now = new Date().toISOString();
    const targetItemId = resolvedEnt.bankItem.id;
    const targetVariantId =
      resolvedEnt.variant?.id || resolvedEnt.bankItem.defaultVariantId;

    onUpdateBank((prev) => ({
      ...prev,
      items: prev.items.map((it) => {
        if (it.id !== targetItemId) return it;
        return {
          ...it,
          title: resolvedEnt.title,
          subtitle: resolvedEnt.subtitle,
          location: resolvedEnt.location,
          dateText: resolvedEnt.dateText,
          url: resolvedEnt.url || undefined,
          updatedAt: now,
          variants: it.variants.map((v) =>
            v.id === targetVariantId
              ? {
                  ...v,
                  summary: resolvedEnt.summary,
                  bullets: structuredCloneSafe(resolvedEnt.visibleBullets),
                  tags: [...resolvedEnt.tags],
                  updatedAt: now,
                }
              : v,
          ),
        };
      }),
    }));

    updateEntry(sectionId, entryId, (entry) => {
      const next = { ...entry };
      delete next.override;
      return next;
    });

    onToast("Pushed local edits to Career Bank", "success");
  };

  const resetEntryOverride = (sectionId: string, entryId: string) => {
    updateEntry(sectionId, entryId, (entry) => {
      const next = { ...entry };
      delete next.override;
      return next;
    });
    onToast("Reverted entry to Career Bank version", "neutral");
  };

  const handleSelectOnCanvas = (sectionId: string, entryId: string) => {
    setSelectedTarget({ kind: "entry", sectionId, entryId });
    setCenterTab("content");
    setMobileTab("edit");
    setCollapsedSections((prev) => {
      if (!prev.has(sectionId)) return prev;
      const next = new Set(prev);
      next.delete(sectionId);
      return next;
    });
    window.setTimeout(() => {
      const el = entryRefs.current[entryId];
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  const handleSelectHeaderOnCanvas = () => {
    setSelectedTarget({ kind: "header" });
    setCenterTab("content");
    setMobileTab("edit");
    window.setTimeout(() => {
      headerBlockRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  };

  const handleOneClickFit = () => {
    const targetPages = pageCount <= 1 ? 1 : pageCount - 1;
    const res = computeOneClickPageFit(
      resume.style,
      measuredHeightPx,
      targetPages,
    );
    if (res.changed) {
      updateStyle(res.style);
    }
    onToast(res.message, res.changed ? "success" : "neutral");
  };

  const handleCreatePieceFromStudio = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = newPieceTitle.trim();
    if (!cleanTitle) return;
    const now = new Date().toISOString();
    const varId = createResumeUid("var");
    const bullets: ResumeBulletItem[] = newPieceBulletsRaw
      .split(/\r?\n/)
      .map((l) => l.replace(/^[•\-*▪]\s*/, "").trim())
      .filter(Boolean)
      .map((text) => ({ id: createResumeUid("blt"), text }));

    const newItem: ResumeBankItem = {
      id: createResumeUid("bit"),
      kind: newPieceKind,
      title: cleanTitle,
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
          summary: newPieceSummary.trim(),
          bullets,
          tags: [],
          updatedAt: now,
        },
      ],
    };

    onUpdateBank((prev) => ({
      ...prev,
      items: [newItem, ...prev.items],
    }));

    // Attach immediately to active resume
    const entry = buildResumeEntryFromBankItem(newItem);
    onUpdateResume((prev) => {
      const matchIdx = prev.sections.findIndex((s) => s.kind === newPieceKind);
      if (matchIdx >= 0) {
        return {
          ...prev,
          sections: prev.sections.map((s, idx) =>
            idx === matchIdx
              ? { ...s, visible: true, entries: [...s.entries, entry] }
              : s,
          ),
        };
      }
      return {
        ...prev,
        sections: [
          ...prev.sections,
          {
            id: createResumeUid("rsec"),
            kind: newPieceKind,
            heading: BANK_KIND_META[newPieceKind].defaultHeading,
            visible: true,
            columnPlacement: SECTION_KIND_DEFAULT_COLUMN[newPieceKind],
            entries: [entry],
          },
        ],
      };
    });

    setNewPieceTitle("");
    setNewPieceSubtitle("");
    setNewPieceDate("");
    setNewPieceSummary("");
    setNewPieceBulletsRaw("");
    setNewPieceModalOpen(false);
    onToast(`Added "${newItem.title}" to Bank & Resume`, "success");
  };

  const handleAddSection = (kind: ResumeBankItemKind, customId?: string) => {
    const heading =
      kind === "custom"
        ? bank.customSections.find((c) => c.id === customId)?.label || "Custom"
        : BANK_KIND_META[kind].defaultHeading;
    const sec: ResumeSectionInstance = {
      id: createResumeUid("rsec"),
      kind,
      ...(customId ? { customSectionId: customId } : {}),
      heading,
      visible: true,
      columnPlacement: SECTION_KIND_DEFAULT_COLUMN[kind],
      entries: [],
    };
    onUpdateResume((prev) => ({
      ...prev,
      sections: [...prev.sections, sec],
    }));
  };

  const handleCreateCustomSectionType = (e: React.FormEvent) => {
    e.preventDefault();
    const label = customSecLabel.trim();
    if (!label) return;
    const cId = createResumeUid("csec");
    onUpdateBank((prev) => ({
      ...prev,
      customSections: [
        ...prev.customSections,
        { id: cId, label, layoutHint: "list", createdAt: new Date().toISOString() },
      ],
    }));
    handleAddSection("custom", cId);
    setCustomSecLabel("");
    setAddingCustomSec(false);
  };

  const handleSaveSnapshot = (e: React.FormEvent) => {
    e.preventDefault();
    const snap = createResumeSnapshot(
      resume,
      snapshotName.trim() || `Snapshot ${resume.snapshots.length + 1}`,
      snapshotNote.trim() || undefined,
    );
    onUpdateResume((prev) => ({
      ...prev,
      snapshots: [snap, ...prev.snapshots],
    }));
    setSnapshotName("");
    setSnapshotNote("");
    onToast(`Saved snapshot "${snap.name}"`, "success");
  };

  const handleCopyMarkdown = async () => {
    const md = formatResumeAsMarkdown(resolved, resume);
    try {
      await navigator.clipboard.writeText(md);
      onToast("Copied resume Markdown to clipboard", "success");
    } catch {
      downloadTextFile(
        `${resume.title.replace(/\s+/g, "-").toLowerCase()}.md`,
        md,
        "text/markdown;charset=utf-8",
      );
      onToast("Downloaded Markdown file", "success");
    }
    setExportMenuOpen(false);
  };

  const handleDownloadMarkdown = () => {
    const md = formatResumeAsMarkdown(resolved, resume);
    const slug =
      resume.title
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "resume";
    downloadTextFile(`${slug}.md`, md, "text/markdown;charset=utf-8");
    setExportMenuOpen(false);
    onToast("Downloaded Markdown file", "success");
  };

  const contentSections = useMemo(
    () => resume.sections.filter((s) => s.kind !== "header"),
    [resume.sections],
  );

  const headerSection = resolved.headerSection;
  const headerOverride: ResumeHeaderOverride =
    headerSection?.headerOverride ?? {};
  const statusMeta = RESUME_STATUS_MAP[resume.status] ?? RESUME_STATUS_MAP.drafting;
  const paper =
    PAPER_DIMENSIONS_PX[resume.style.paperSize] ?? PAPER_DIMENSIONS_PX.a4;
  const effectiveScale =
    zoomMode === "fit" ? fitScale : zoomMode === "75" ? 0.75 : 1;

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Studio Top Bar */}
      <header
        className="px-3 sm:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {/* Home Icon Button (replaces <- Resume) */}
          <button
            type="button"
            onClick={onBackToShelf}
            className="h-8 w-8 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            title="Back to Resumes"
            aria-label="Back to Resumes"
          >
            <Home className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setPickerOpen((v) => !v)}
            className="hidden lg:inline-flex h-8 w-8 rounded-lg border items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
            style={{
              backgroundColor: pickerOpen
                ? "var(--accent-soft)"
                : "var(--bg-surface)",
              borderColor: pickerOpen
                ? "var(--accent)"
                : "var(--border-subtle)",
              color: pickerOpen ? "var(--accent)" : "var(--text-secondary)",
            }}
            title={pickerOpen ? "Hide Bank piece picker" : "Show Bank piece picker"}
          >
            {pickerOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div className="min-w-0 flex-1 max-w-md">
            <input
              type="text"
              value={resume.title}
              onChange={(e) => onUpdateResume({ title: e.target.value })}
              className="w-full text-sm font-semibold bg-transparent outline-none border-b border-transparent focus:border-[var(--accent)] truncate"
              aria-label="Resume title"
            />
            <div className="flex items-center gap-2 text-[11px] truncate" style={{ color: "var(--text-muted)" }}>
              <input
                type="text"
                value={resume.targetRole}
                onChange={(e) => onUpdateResume({ targetRole: e.target.value })}
                placeholder="Target role…"
                className="bg-transparent outline-none w-36 truncate hover:text-[var(--text-primary)]"
              />
              <span>·</span>
              <input
                type="text"
                value={resume.companyName}
                onChange={(e) => onUpdateResume({ companyName: e.target.value })}
                placeholder="Company…"
                className="bg-transparent outline-none w-28 truncate hover:text-[var(--text-primary)]"
              />
            </div>
          </div>

          {/* Clickable Status Pill */}
          <div className="relative shrink-0" data-studio-menu>
            <button
              type="button"
              onClick={() => setStatusMenuOpen((v) => !v)}
              className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{
                borderColor: `${statusMeta.color}40`,
                backgroundColor: `${statusMeta.color}14`,
                color: statusMeta.color,
              }}
            >
              <span>{statusMeta.label}</span>
              <ChevronDown className="w-3 h-3" />
            </button>
            {statusMenuOpen && (
              <div
                className="absolute left-0 top-full mt-1 z-40 w-36 rounded-lg border py-1 shadow-lg"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                {RESUME_STATUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      onUpdateResume({ status: opt.id as ResumeStatus });
                      setStatusMenuOpen(false);
                    }}
                    className="w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    style={{
                      color:
                        resume.status === opt.id
                          ? opt.color
                          : "var(--text-primary)",
                    }}
                  >
                    <span>{opt.label}</span>
                    {resume.status === opt.id && <Check className="w-3 h-3" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenCareerBank}
            className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Bank</span>
          </button>

          <button
            type="button"
            onClick={() => setHistoryOpen(true)}
            className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title="Named snapshots history"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              Snapshots ({resume.snapshots.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => onDuplicateResume(resume.id)}
            className="hidden sm:inline-flex h-8 w-8 rounded-lg border items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title="Duplicate resume"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>

          {/* Export Menu: Print/PDF + Markdown */}
          <div className="relative" data-studio-menu>
            <button
              type="button"
              onClick={() => setExportMenuOpen((v) => !v)}
              className="h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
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
              <div
                className="absolute right-0 top-full mt-1.5 z-40 w-52 rounded-xl border py-1.5 shadow-lg"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setExportMenuOpen(false);
                    onPrintResume(resume);
                  }}
                  className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print / Save as PDF</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                >
                  <FileCode2 className="w-3.5 h-3.5" />
                  <span>Copy Markdown</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  className="w-full px-3 py-2 text-left text-xs flex items-center gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download Markdown (.md)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Mobile / Narrow-Screen Responsive Tabs: Pieces | Edit | Preview */}
      <div
        className="lg:hidden px-3 py-2 border-b shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="grid grid-cols-3 p-0.5 rounded-lg border gap-0.5"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {(
            [
              { id: "pieces", label: "Pieces" },
              { id: "edit", label: "Edit" },
              { id: "preview", label: "Preview" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMobileTab(t.id)}
              className="h-7 rounded-md text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor:
                  mobileTab === t.id
                    ? "var(--bg-surface-subtle)"
                    : "transparent",
                color:
                  mobileTab === t.id
                    ? "var(--text-primary)"
                    : "var(--text-muted)",
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* 3-Pane Studio Body */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* PANE 1: LEFT PIECE PICKER (One-click Toggle Checklist from Bank) */}
        <aside
          className={`${
            mobileTab === "pieces"
              ? "flex w-full"
              : pickerOpen
                ? "hidden lg:flex lg:w-[270px] xl:w-[295px]"
                : "hidden"
          } shrink-0 border-r flex-col overflow-hidden`}
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div
            className="p-3 border-b space-y-2 shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold">Bank Pieces</span>
              <button
                type="button"
                onClick={() => setNewPieceModalOpen(true)}
                className="h-7 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent-soft)",
                  color: "var(--accent)",
                }}
              >
                <Plus className="w-3 h-3" />
                <span>New Piece</span>
              </button>
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
              />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="Filter pieces…"
                className="w-full h-7.5 pl-8 pr-6 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              {pickerSearch && (
                <button
                  type="button"
                  onClick={() => setPickerSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <select
              value={pickerKind}
              onChange={(e) =>
                setPickerKind(e.target.value as ResumeBankItemKind | "all")
              }
              className="w-full h-7 px-2 rounded-lg border text-[11px] outline-none cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <option value="all">All categories ({bank.items.length})</option>
              {ORDERED_KINDS.map((k) => (
                <option key={k} value={k}>
                  {BANK_KIND_META[k].pluralLabel}
                </option>
              ))}
            </select>
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
            {groupedBankItems.length === 0 ? (
              <div
                className="p-4 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                No matching pieces in Bank.
              </div>
            ) : (
              groupedBankItems.map((grp) => (
                <div key={grp.kind} className="space-y-1">
                  <div
                    className="px-1.5 text-[11px] font-semibold"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {grp.label}
                  </div>
                  {grp.items.map((item) => {
                    const link = linkedEntryMap.get(item.id);
                    const checked = Boolean(link);
                    return (
                      <div
                        key={item.id}
                        className="px-2 py-1.5 rounded-lg border transition-colors"
                        style={{
                          backgroundColor: checked
                            ? "var(--bg-surface)"
                            : "transparent",
                          borderColor: checked
                            ? "var(--border-strong)"
                            : "transparent",
                        }}
                      >
                        <label className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBankItemInResume(item)}
                            className="mt-0.5 accent-[var(--accent)] cursor-pointer shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="text-xs font-medium leading-snug truncate">
                              {item.title}
                            </div>
                            {(item.subtitle || item.dateText) && (
                              <div
                                className="text-[10px] truncate"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {[item.subtitle, item.dateText]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </div>
                            )}
                          </div>
                        </label>

                        {checked &&
                          link &&
                          item.variants.length > 1 && (
                            <div className="mt-1.5 pl-5">
                              <select
                                value={link.entry.variantId}
                                onChange={(e) =>
                                  updateEntry(
                                    link.sectionId,
                                    link.entry.id,
                                    (ent) => ({
                                      ...ent,
                                      variantId: e.target.value,
                                    }),
                                  )
                                }
                                className="w-full h-6.5 px-1.5 rounded border text-[11px] outline-none cursor-pointer"
                                style={{
                                  backgroundColor: "var(--bg-canvas)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              >
                                {item.variants.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    Variant: {v.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </aside>

        {/* PANE 2: CENTER EDITOR (Dedicated Content | Style Tabs) */}
        <section
          className={`${
            mobileTab === "edit" ? "flex" : "hidden lg:flex"
          } flex-1 min-w-0 flex-col overflow-hidden border-r`}
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Content | Style Tab Header */}
          <div
            className="px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div
              className="inline-flex p-0.5 rounded-lg border gap-0.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <button
                type="button"
                onClick={() => setCenterTab("content")}
                className="h-7 px-3 rounded-md text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    centerTab === "content"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    centerTab === "content"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                Content
              </button>
              <button
                type="button"
                onClick={() => setCenterTab("style")}
                className="h-7 px-3 rounded-md text-xs font-semibold cursor-pointer transition-colors"
                style={{
                  backgroundColor:
                    centerTab === "style"
                      ? "var(--accent-soft)"
                      : "transparent",
                  color:
                    centerTab === "style"
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                Style
              </button>
            </div>

            {centerTab === "content" && (
              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setCollapsedSections(new Set())}
                  className="px-2 py-1 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Expand all
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCollapsedSections(
                      new Set(contentSections.map((s) => s.id)),
                    )
                  }
                  className="px-2 py-1 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  Collapse all
                </button>
              </div>
            )}
          </div>

          {centerTab === "content" ? (
            <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
              {/* Header & Identity Block */}
              <div
                ref={headerBlockRef}
                className="rounded-xl border p-3.5 space-y-3"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor:
                    selectedTarget?.kind === "header"
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold">
                      Header &amp; Contact
                    </span>
                    {resolved.header?.isOverridden && (
                      <span
                        className="text-[10px] font-medium px-1.5 py-0.5 rounded border"
                        style={{
                          borderColor: "var(--border-strong)",
                          color: "var(--accent)",
                        }}
                      >
                        Overridden locally
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5">
                    {bank.headers.length > 0 && headerSection && (
                      <select
                        value={
                          headerSection.headerVariantId ||
                          bank.defaultHeaderId ||
                          bank.headers[0]?.id ||
                          ""
                        }
                        onChange={(e) =>
                          updateSection(headerSection.id, (sec) => ({
                            ...sec,
                            headerVariantId: e.target.value,
                          }))
                        }
                        className="h-7 px-2 rounded-md border text-[11px] outline-none cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {bank.headers.map((h) => (
                          <option key={h.id} value={h.id}>
                            Profile: {h.name}
                          </option>
                        ))}
                      </select>
                    )}

                    {resolved.header?.isOverridden && headerSection && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSection(headerSection.id, (sec) => {
                            const next = { ...sec };
                            delete next.headerOverride;
                            return next;
                          })
                        }
                        className="h-7 px-2 rounded-md border text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                        title="Reset header overrides"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}

                    {headerSection && (
                      <button
                        type="button"
                        onClick={() =>
                          updateSection(headerSection.id, (sec) => ({
                            ...sec,
                            visible: !sec.visible,
                          }))
                        }
                        className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{
                          color: headerSection.visible
                            ? "var(--text-secondary)"
                            : "var(--text-muted)",
                        }}
                        title={
                          headerSection.visible ? "Hide header" : "Show header"
                        }
                      >
                        {headerSection.visible ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {resolved.header && headerSection && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(
                      [
                        { key: "fullName", label: "Full Name" },
                        { key: "headline", label: "Headline" },
                        { key: "email", label: "Email" },
                        { key: "phone", label: "Phone" },
                        { key: "location", label: "Location" },
                        { key: "website", label: "Website" },
                      ] as const
                    ).map((f) => (
                      <input
                        key={f.key}
                        type="text"
                        value={
                          headerOverride[f.key] ??
                          resolved.header?.[f.key] ??
                          ""
                        }
                        onChange={(e) => {
                          const val = e.target.value;
                          updateSection(headerSection.id, (sec) => ({
                            ...sec,
                            headerOverride: {
                              ...(sec.headerOverride ?? {}),
                              [f.key]: val,
                            },
                          }));
                        }}
                        placeholder={f.label}
                        className="h-7.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    ))}
                  </div>
                )}
              </div>

              {/* Sections List */}
              {contentSections.map((sec, secIdx) => {
                const resolvedSec = resolved.sections.find(
                  (rs) => rs.section.id === sec.id,
                );
                const isCollapsed = collapsedSections.has(sec.id);
                const allSecIndices = resume.sections
                  .map((s, i) => (s.kind !== "header" ? i : -1))
                  .filter((i) => i !== -1);
                const actualIdx = resume.sections.findIndex(
                  (s) => s.id === sec.id,
                );

                return (
                  <div
                    key={sec.id}
                    draggable
                    onDragStart={() => setDragSectionId(sec.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (!dragSectionId || dragSectionId === sec.id) return;
                      const fromIdx = resume.sections.findIndex(
                        (s) => s.id === dragSectionId,
                      );
                      const toIdx = resume.sections.findIndex(
                        (s) => s.id === sec.id,
                      );
                      if (fromIdx >= 0 && toIdx >= 0) {
                        onUpdateResume((prev) => ({
                          ...prev,
                          sections: reorderArr(prev.sections, fromIdx, toIdx),
                        }));
                      }
                      setDragSectionId(null);
                    }}
                    className="rounded-xl border overflow-hidden"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      opacity: sec.visible ? 1 : 0.6,
                    }}
                  >
                    {/* Section Header Bar */}
                    <div
                      className="px-3 py-2 border-b flex flex-wrap items-center justify-between gap-2"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        <GripVertical
                          className="w-3.5 h-3.5 shrink-0 cursor-grab"
                          style={{ color: "var(--text-muted)" }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setCollapsedSections((prev) => {
                              const next = new Set(prev);
                              if (next.has(sec.id)) next.delete(sec.id);
                              else next.add(sec.id);
                              return next;
                            })
                          }
                          className="p-0.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                        >
                          {isCollapsed ? (
                            <ChevronRight className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <input
                          type="text"
                          value={sec.heading}
                          onChange={(e) =>
                            updateSection(sec.id, (s) => ({
                              ...s,
                              heading: e.target.value,
                            }))
                          }
                          className="text-xs font-semibold bg-transparent outline-none border-b border-transparent focus:border-[var(--accent)] min-w-0 flex-1"
                        />
                        <span
                          className="text-[10px] font-mono-tabular shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {sec.entries.length}
                        </span>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isTwoCol && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSection(sec.id, (s) => ({
                                ...s,
                                columnPlacement:
                                  (s.columnPlacement ??
                                    SECTION_KIND_DEFAULT_COLUMN[s.kind]) ===
                                  "side"
                                    ? "main"
                                    : "side",
                              }))
                            }
                            className="h-6.5 px-2 rounded border text-[10px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                              color: "var(--text-secondary)",
                            }}
                            title="Switch column placement"
                          >
                            <Columns2 className="w-3 h-3" />
                            <span>
                              {(sec.columnPlacement ??
                                SECTION_KIND_DEFAULT_COLUMN[sec.kind]) ===
                              "side"
                                ? "Side"
                                : "Main"}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          disabled={secIdx === 0}
                          onClick={() => {
                            const prevActual = allSecIndices[secIdx - 1];
                            if (prevActual !== undefined) {
                              onUpdateResume((prev) => ({
                                ...prev,
                                sections: reorderArr(
                                  prev.sections,
                                  actualIdx,
                                  prevActual,
                                ),
                              }));
                            }
                          }}
                          className="h-6.5 w-6.5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] disabled:opacity-25 cursor-pointer"
                          title="Move section up"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={secIdx === contentSections.length - 1}
                          onClick={() => {
                            const nextActual = allSecIndices[secIdx + 1];
                            if (nextActual !== undefined) {
                              onUpdateResume((prev) => ({
                                ...prev,
                                sections: reorderArr(
                                  prev.sections,
                                  actualIdx,
                                  nextActual,
                                ),
                              }));
                            }
                          }}
                          className="h-6.5 w-6.5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] disabled:opacity-25 cursor-pointer"
                          title="Move section down"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateSection(sec.id, (s) => ({
                              ...s,
                              visible: !s.visible,
                            }))
                          }
                          className="h-6.5 w-6.5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                          title={sec.visible ? "Hide section" : "Show section"}
                        >
                          {sec.visible ? (
                            <Eye className="w-3.5 h-3.5" />
                          ) : (
                            <EyeOff className="w-3.5 h-3.5" />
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
                          className="h-6.5 w-6.5 rounded flex items-center justify-center hover:bg-[var(--bg-surface)] cursor-pointer"
                          style={{ color: "var(--danger)" }}
                          title="Remove section from resume"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Section Entries */}
                    {!isCollapsed && (
                      <div className="p-2.5 space-y-2.5">
                        {(!resolvedSec || resolvedSec.entries.length === 0) ? (
                          <div
                            className="py-3 text-center text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            No pieces in this section. Toggle pieces from the
                            left Bank checklist.
                          </div>
                        ) : (
                          resolvedSec.entries.map((item, entIdx) => {
                            const focused =
                              selectedTarget?.kind === "entry" &&
                              selectedTarget.entryId === item.entry.id;

                            return (
                              <div
                                key={item.entry.id}
                                ref={(el) => {
                                  entryRefs.current[item.entry.id] = el;
                                }}
                                onClick={() =>
                                  setSelectedTarget({
                                    kind: "entry",
                                    sectionId: sec.id,
                                    entryId: item.entry.id,
                                  })
                                }
                                className="rounded-lg border p-3 space-y-2.5 transition-colors"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: focused
                                    ? "var(--accent)"
                                    : "var(--border-subtle)",
                                  opacity: item.entry.visible ? 1 : 0.55,
                                }}
                              >
                                {/* Entry Toolbar */}
                                <div className="flex flex-wrap items-center justify-between gap-1.5">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    {item.bankItem &&
                                      item.bankItem.variants.length > 1 && (
                                        <select
                                          value={item.entry.variantId}
                                          onChange={(e) =>
                                            updateEntry(
                                              sec.id,
                                              item.entry.id,
                                              (ent) => ({
                                                ...ent,
                                                variantId: e.target.value,
                                              }),
                                            )
                                          }
                                          className="h-6.5 px-1.5 rounded border text-[11px] outline-none cursor-pointer"
                                          style={{
                                            backgroundColor: "var(--bg-canvas)",
                                            borderColor: "var(--border-subtle)",
                                          }}
                                        >
                                          {item.bankItem.variants.map((v) => (
                                            <option key={v.id} value={v.id}>
                                              {v.name}
                                            </option>
                                          ))}
                                        </select>
                                      )}

                                    {item.isOverridden && (
                                      <div className="flex items-center gap-1">
                                        <span
                                          className="text-[10px] font-medium px-1.5 py-0.5 rounded border"
                                          style={{
                                            borderColor: "var(--border-strong)",
                                            color: "var(--accent)",
                                          }}
                                        >
                                          Edited locally
                                        </span>
                                        {item.bankItem && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              pushEntryOverrideToBank(
                                                sec.id,
                                                item.entry.id,
                                              )
                                            }
                                            className="h-6 px-2 rounded border text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                                            style={{
                                              borderColor: "var(--accent)",
                                              color: "var(--accent)",
                                            }}
                                            title="Update linked Career Bank piece with these edits"
                                          >
                                            <UploadCloud className="w-3 h-3" />
                                            <span>Push to Bank</span>
                                          </button>
                                        )}
                                        <button
                                          type="button"
                                          onClick={() =>
                                            resetEntryOverride(
                                              sec.id,
                                              item.entry.id,
                                            )
                                          }
                                          className="h-6 px-1.5 rounded text-[10px] cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                                          style={{ color: "var(--text-muted)" }}
                                          title="Reset to Bank version"
                                        >
                                          Reset
                                        </button>
                                      </div>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={entIdx === 0}
                                      onClick={() =>
                                        updateSection(sec.id, (s) => ({
                                          ...s,
                                          entries: reorderArr(
                                            s.entries,
                                            entIdx,
                                            entIdx - 1,
                                          ),
                                        }))
                                      }
                                      className="h-6.5 w-6.5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] disabled:opacity-25 cursor-pointer"
                                      title="Move entry up"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        entIdx ===
                                        resolvedSec.entries.length - 1
                                      }
                                      onClick={() =>
                                        updateSection(sec.id, (s) => ({
                                          ...s,
                                          entries: reorderArr(
                                            s.entries,
                                            entIdx,
                                            entIdx + 1,
                                          ),
                                        }))
                                      }
                                      className="h-6.5 w-6.5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] disabled:opacity-25 cursor-pointer"
                                      title="Move entry down"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateEntry(
                                          sec.id,
                                          item.entry.id,
                                          (ent) => ({
                                            ...ent,
                                            visible: !ent.visible,
                                          }),
                                        )
                                      }
                                      className="h-6.5 w-6.5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                      title={
                                        item.entry.visible
                                          ? "Hide entry without deleting"
                                          : "Show entry"
                                      }
                                    >
                                      {item.entry.visible ? (
                                        <Eye className="w-3.5 h-3.5" />
                                      ) : (
                                        <EyeOff className="w-3.5 h-3.5" />
                                      )}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        updateSection(sec.id, (s) => ({
                                          ...s,
                                          entries: s.entries.filter(
                                            (e) => e.id !== item.entry.id,
                                          ),
                                        }))
                                      }
                                      className="h-6.5 w-6.5 rounded flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                      style={{ color: "var(--danger)" }}
                                      title="Remove entry from resume"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>

                                {/* Entry Fields */}
                                {sec.kind !== "summary" && (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    <input
                                      type="text"
                                      value={item.title}
                                      onChange={(e) =>
                                        patchEntryOverride(
                                          sec.id,
                                          item.entry.id,
                                          { title: e.target.value },
                                        )
                                      }
                                      placeholder="Title"
                                      className="h-7.5 px-2.5 rounded-md border text-xs font-medium outline-none focus:border-[var(--accent)]"
                                      style={{
                                        backgroundColor: "var(--bg-canvas)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    />
                                    {sec.kind !== "skills" && (
                                      <input
                                        type="text"
                                        value={item.subtitle}
                                        onChange={(e) =>
                                          patchEntryOverride(
                                            sec.id,
                                            item.entry.id,
                                            { subtitle: e.target.value },
                                          )
                                        }
                                        placeholder="Company / School"
                                        className="h-7.5 px-2.5 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
                                        style={{
                                          backgroundColor: "var(--bg-canvas)",
                                          borderColor: "var(--border-subtle)",
                                        }}
                                      />
                                    )}
                                    {sec.kind === "skills" ? (
                                      <input
                                        type="text"
                                        value={item.tags.join(", ")}
                                        onChange={(e) =>
                                          patchEntryOverride(
                                            sec.id,
                                            item.entry.id,
                                            {
                                              tags: e.target.value
                                                .split(",")
                                                .map((t) => t.trim())
                                                .filter(Boolean),
                                            },
                                          )
                                        }
                                        placeholder="Skill 1, Skill 2, Skill 3"
                                        className="h-7.5 px-2.5 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
                                        style={{
                                          backgroundColor: "var(--bg-canvas)",
                                          borderColor: "var(--border-subtle)",
                                        }}
                                      />
                                    ) : (
                                      <>
                                        <input
                                          type="text"
                                          value={item.dateText}
                                          onChange={(e) =>
                                            patchEntryOverride(
                                              sec.id,
                                              item.entry.id,
                                              { dateText: e.target.value },
                                            )
                                          }
                                          placeholder="Dates"
                                          className="h-7.5 px-2.5 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
                                          style={{
                                            backgroundColor: "var(--bg-canvas)",
                                            borderColor: "var(--border-subtle)",
                                          }}
                                        />
                                        <input
                                          type="text"
                                          value={item.location}
                                          onChange={(e) =>
                                            patchEntryOverride(
                                              sec.id,
                                              item.entry.id,
                                              { location: e.target.value },
                                            )
                                          }
                                          placeholder="Location"
                                          className="h-7.5 px-2.5 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
                                          style={{
                                            backgroundColor: "var(--bg-canvas)",
                                            borderColor: "var(--border-subtle)",
                                          }}
                                        />
                                      </>
                                    )}
                                  </div>
                                )}

                                {(sec.kind === "summary" ||
                                  item.summary) && (
                                  <textarea
                                    rows={sec.kind === "summary" ? 3 : 2}
                                    value={item.summary}
                                    onChange={(e) =>
                                      patchEntryOverride(sec.id, item.entry.id, {
                                        summary: e.target.value,
                                      })
                                    }
                                    placeholder="Summary text…"
                                    className="w-full p-2 rounded-md border text-xs leading-relaxed outline-none focus:border-[var(--accent)] resize-y"
                                    style={{
                                      backgroundColor: "var(--bg-canvas)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />
                                )}

                                {/* Bullets with per-bullet Eye toggle to hide without deleting */}
                                {sec.kind !== "summary" &&
                                  sec.kind !== "skills" && (
                                    <div className="space-y-1.5">
                                      {item.bullets.map((b, bIdx) => {
                                        const isHidden =
                                          item.hiddenBulletIds.has(b.id);
                                        return (
                                          <div
                                            key={b.id}
                                            className="flex items-start gap-1.5"
                                            style={{
                                              opacity: isHidden ? 0.45 : 1,
                                            }}
                                          >
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const nextHidden = new Set(
                                                  item.hiddenBulletIds,
                                                );
                                                if (nextHidden.has(b.id))
                                                  nextHidden.delete(b.id);
                                                else nextHidden.add(b.id);
                                                patchEntryOverride(
                                                  sec.id,
                                                  item.entry.id,
                                                  {
                                                    hiddenBulletIds:
                                                      Array.from(nextHidden),
                                                  },
                                                );
                                              }}
                                              className="mt-1.5 p-1 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer shrink-0"
                                              style={{
                                                color: isHidden
                                                  ? "var(--text-muted)"
                                                  : "var(--text-secondary)",
                                              }}
                                              title={
                                                isHidden
                                                  ? "Show bullet"
                                                  : "Hide bullet without deleting"
                                              }
                                            >
                                              {isHidden ? (
                                                <EyeOff className="w-3 h-3" />
                                              ) : (
                                                <Eye className="w-3 h-3" />
                                              )}
                                            </button>
                                            <textarea
                                              rows={2}
                                              value={b.text}
                                              onChange={(e) => {
                                                const val = e.target.value;
                                                patchEntryOverride(
                                                  sec.id,
                                                  item.entry.id,
                                                  {
                                                    bullets: item.bullets.map(
                                                      (row) =>
                                                        row.id === b.id
                                                          ? {
                                                              ...row,
                                                              text: val,
                                                            }
                                                          : row,
                                                    ),
                                                  },
                                                );
                                              }}
                                              className="flex-1 px-2 py-1.5 rounded-md border text-xs leading-relaxed outline-none focus:border-[var(--accent)] resize-y"
                                              style={{
                                                backgroundColor:
                                                  "var(--bg-canvas)",
                                                borderColor:
                                                  "var(--border-subtle)",
                                              }}
                                            />
                                            <div className="flex flex-col gap-0.5 pt-0.5">
                                              <button
                                                type="button"
                                                disabled={bIdx === 0}
                                                onClick={() =>
                                                  patchEntryOverride(
                                                    sec.id,
                                                    item.entry.id,
                                                    {
                                                      bullets: reorderArr(
                                                        item.bullets,
                                                        bIdx,
                                                        bIdx - 1,
                                                      ),
                                                    },
                                                  )
                                                }
                                                className="p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] disabled:opacity-25 cursor-pointer"
                                              >
                                                <ArrowUp className="w-2.5 h-2.5" />
                                              </button>
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  patchEntryOverride(
                                                    sec.id,
                                                    item.entry.id,
                                                    {
                                                      bullets:
                                                        item.bullets.filter(
                                                          (row) =>
                                                            row.id !== b.id,
                                                        ),
                                                    },
                                                  )
                                                }
                                                className="p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                                style={{
                                                  color: "var(--danger)",
                                                }}
                                              >
                                                <X className="w-2.5 h-2.5" />
                                              </button>
                                            </div>
                                          </div>
                                        );
                                      })}
                                      <button
                                        type="button"
                                        onClick={() =>
                                          patchEntryOverride(
                                            sec.id,
                                            item.entry.id,
                                            {
                                              bullets: [
                                                ...item.bullets,
                                                {
                                                  id: createResumeUid("blt"),
                                                  text: "",
                                                },
                                              ],
                                            },
                                          )
                                        }
                                        className="text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:underline"
                                        style={{ color: "var(--accent)" }}
                                      >
                                        <Plus className="w-3 h-3" /> Add bullet
                                      </button>
                                    </div>
                                  )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Add Section / Create Custom Section Type */}
              <div
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div
                  className="text-[11px] font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  Add Section
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      "summary",
                      "experience",
                      "projects",
                      "skills",
                      "education",
                      "certifications",
                      "awards",
                      "links",
                    ] as const
                  ).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => handleAddSection(k)}
                      className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{BANK_KIND_META[k].label}</span>
                    </button>
                  ))}

                  {bank.customSections.map((cdef) => (
                    <button
                      key={cdef.id}
                      type="button"
                      onClick={() => handleAddSection("custom", cdef.id)}
                      className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <Plus className="w-3 h-3" />
                      <span>{cdef.label}</span>
                    </button>
                  ))}

                  {addingCustomSec ? (
                    <form
                      onSubmit={handleCreateCustomSectionType}
                      className="inline-flex items-center gap-1"
                    >
                      <input
                        type="text"
                        value={customSecLabel}
                        onChange={(e) => setCustomSecLabel(e.target.value)}
                        placeholder="Custom section name…"
                        autoFocus
                        className="h-7 w-40 px-2 rounded-md border text-[11px] outline-none"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                      <button
                        type="submit"
                        className="h-7 px-2.5 rounded-md text-[11px] font-semibold cursor-pointer"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        Create
                      </button>
                    </form>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingCustomSec(true)}
                      className="h-7 px-2.5 rounded-md border border-dashed text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      style={{
                        borderColor: "var(--border-strong)",
                        color: "var(--accent)",
                      }}
                    >
                      <Plus className="w-3 h-3" />
                      <span>New custom type</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            /* DEDICATED STYLE TAB */
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-5">
              {/* 8 Templates Grid */}
              <div className="space-y-2">
                <div className="text-xs font-semibold">
                  Template ({RESUME_TEMPLATE_OPTIONS.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {RESUME_TEMPLATE_OPTIONS.map((tpl) => {
                    const active = resume.style.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => updateStyle({ templateId: tpl.id })}
                        className="p-2.5 rounded-xl border text-left cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-canvas)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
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

              {/* Accent Color */}
              <div className="space-y-2">
                <div className="text-xs font-semibold">Accent Color</div>
                <div className="flex flex-wrap items-center gap-2">
                  {RESUME_ACCENT_SWATCHES.map((sw) => {
                    const active =
                      resume.style.accentColor.toLowerCase() ===
                      sw.toLowerCase();
                    return (
                      <button
                        key={sw}
                        type="button"
                        onClick={() => updateStyle({ accentColor: sw })}
                        className="w-6 h-6 rounded-full border cursor-pointer transition-transform"
                        style={{
                          backgroundColor: sw,
                          borderColor: active
                            ? "var(--text-primary)"
                            : "transparent",
                          transform: active ? "scale(1.15)" : "scale(1)",
                        }}
                        aria-label={`Accent ${sw}`}
                      />
                    );
                  })}
                  <input
                    type="color"
                    value={resume.style.accentColor}
                    onChange={(e) =>
                      updateStyle({ accentColor: e.target.value })
                    }
                    className="w-7 h-7 rounded border cursor-pointer"
                    title="Custom accent color"
                  />
                </div>
              </div>

              {/* Font, Paper Size, Header Alignment */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span
                    className="text-[11px] font-medium block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Font Family
                  </span>
                  <select
                    value={resume.style.fontFamily}
                    onChange={(e) =>
                      updateStyle({
                        fontFamily: e.target.value as ResumeFontId,
                      })
                    }
                    className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {RESUME_FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span
                    className="text-[11px] font-medium block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Paper Size
                  </span>
                  <select
                    value={resume.style.paperSize}
                    onChange={(e) =>
                      updateStyle({
                        paperSize: e.target.value as ResumePaperSize,
                      })
                    }
                    className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <option value="a4">A4 (210 × 297 mm)</option>
                    <option value="letter">US Letter (8.5 × 11 in)</option>
                  </select>
                </label>

                <div className="space-y-1">
                  <span
                    className="text-[11px] font-medium block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Header Alignment
                  </span>
                  <div
                    className="grid grid-cols-2 p-0.5 rounded-lg border h-8.5"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {(["left", "center"] as const).map((align) => (
                      <button
                        key={align}
                        type="button"
                        onClick={() => updateStyle({ headerAlign: align })}
                        className="rounded-md text-xs font-medium capitalize cursor-pointer"
                        style={{
                          backgroundColor:
                            (resume.style.headerAlign ?? "left") === align
                              ? "var(--bg-surface)"
                              : "transparent",
                        }}
                      >
                        {align}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Typography & Spacing Sliders */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <label className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>
                      Font Size
                    </span>
                    <span className="font-mono-tabular">
                      {resume.style.fontSizePt} pt
                    </span>
                  </div>
                  <input
                    type="range"
                    min={8}
                    max={12.5}
                    step={0.5}
                    value={resume.style.fontSizePt}
                    onChange={(e) =>
                      updateStyle({ fontSizePt: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>
                      Line Height
                    </span>
                    <span className="font-mono-tabular">
                      {resume.style.lineHeight}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.1}
                    max={1.7}
                    step={0.04}
                    value={resume.style.lineHeight}
                    onChange={(e) =>
                      updateStyle({ lineHeight: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>
                      Page Margin
                    </span>
                    <span className="font-mono-tabular">
                      {resume.style.marginMm} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={7}
                    max={24}
                    step={1}
                    value={resume.style.marginMm}
                    onChange={(e) =>
                      updateStyle({ marginMm: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </label>

                <label className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span style={{ color: "var(--text-secondary)" }}>
                      Section Spacing
                    </span>
                    <span className="font-mono-tabular">
                      {resume.style.sectionGapPx} px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={4}
                    max={24}
                    step={1}
                    value={resume.style.sectionGapPx}
                    onChange={(e) =>
                      updateStyle({ sectionGapPx: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </section>

        {/* PANE 3: LIVE PAPER PREVIEW */}
        <aside
          className={`${
            mobileTab === "preview" ? "flex w-full" : "hidden lg:flex lg:w-[44%] xl:w-[46%]"
          } shrink-0 flex-col overflow-hidden`}
          style={{ backgroundColor: "var(--bg-surface-subtle)" }}
        >
          {/* Preview Toolbar: Zoom, Page Count, Page-Break Toggle, One-Click Fit */}
          <div
            className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <div className="flex items-center gap-2">
              <span
                className="text-xs font-mono-tabular font-medium"
                style={{
                  color: pageCount > 1 ? "var(--warning)" : "var(--text-secondary)",
                }}
              >
                {pageCount} {pageCount === 1 ? "page" : "pages"}
              </span>

              {pageCount > 1 && (
                <button
                  type="button"
                  onClick={handleOneClickFit}
                  className="h-7 px-2.5 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent-soft)",
                    color: "var(--accent)",
                  }}
                  title="Auto-tighten spacing and font size to fit fewer pages"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>One-Click Fit ({pageCount - 1}p)</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowPageBreaks((v) => !v)}
                className="h-7 px-2 rounded-md border text-[11px] cursor-pointer"
                style={{
                  backgroundColor: showPageBreaks
                    ? "var(--bg-surface-subtle)"
                    : "transparent",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Page breaks
              </button>

              <div
                className="flex items-center p-0.5 rounded-md border"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                {(["fit", "75", "100"] as const).map((z) => (
                  <button
                    key={z}
                    type="button"
                    onClick={() => setZoomMode(z)}
                    className="h-6 px-2 rounded text-[11px] font-mono-tabular cursor-pointer"
                    style={{
                      backgroundColor:
                        zoomMode === z ? "var(--bg-surface)" : "transparent",
                      color:
                        zoomMode === z
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                    }}
                  >
                    {z === "fit" ? "Fit" : `${z}%`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div
            ref={previewWrapRef}
            className="flex-1 overflow-auto p-4 sm:p-5 flex justify-center items-start"
          >
            <div
              style={{
                width: `${paper.width * effectiveScale}px`,
                minHeight: `${
                  Math.max(paper.height, measuredHeightPx || paper.height) *
                  effectiveScale
                }px`,
              }}
            >
              <div
                style={{
                  transform: `scale(${effectiveScale})`,
                  transformOrigin: "top left",
                  width: `${paper.width}px`,
                }}
              >
                <ResumePaperCanvas
                  resume={resume}
                  bank={bank}
                  showPageBreaks={showPageBreaks}
                  interactive={true}
                  selectedTarget={selectedTarget}
                  onSelectHeader={handleSelectHeaderOnCanvas}
                  onSelectEntry={handleSelectOnCanvas}
                  onMeasureHeight={(h, pages) => {
                    setMeasuredHeightPx(h);
                    setPageCount(pages);
                  }}
                />
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Inline Modal: Create New Piece in Bank & Attach to Resume */}
      {newPieceModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.45)" }}
          onClick={() => setNewPieceModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border shadow-xl overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <h3 className="text-sm font-semibold">
                New Career Bank Piece
              </h3>
              <button
                type="button"
                onClick={() => setNewPieceModalOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form
              onSubmit={handleCreatePieceFromStudio}
              className="p-4 space-y-3"
            >
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span
                    className="text-[11px] font-medium block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Category
                  </span>
                  <select
                    value={newPieceKind}
                    onChange={(e) =>
                      setNewPieceKind(
                        e.target.value as Exclude<ResumeBankItemKind, "custom">,
                      )
                    }
                    className="w-full h-8.5 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {(
                      [
                        "experience",
                        "projects",
                        "summary",
                        "skills",
                        "education",
                        "certifications",
                        "awards",
                        "links",
                      ] as const
                    ).map((k) => (
                      <option key={k} value={k}>
                        {BANK_KIND_META[k].label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span
                    className="text-[11px] font-medium block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Dates (Optional)
                  </span>
                  <input
                    type="text"
                    value={newPieceDate}
                    onChange={(e) => setNewPieceDate(e.target.value)}
                    placeholder="2023 — Present"
                    className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </label>
              </div>
              <input
                type="text"
                value={newPieceTitle}
                onChange={(e) => setNewPieceTitle(e.target.value)}
                placeholder="Title (e.g. Staff Engineer or Core Skills)"
                autoFocus
                required
                className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <input
                type="text"
                value={newPieceSubtitle}
                onChange={(e) => setNewPieceSubtitle(e.target.value)}
                placeholder="Subtitle / Organization (Optional)"
                className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <textarea
                rows={2}
                value={newPieceSummary}
                onChange={(e) => setNewPieceSummary(e.target.value)}
                placeholder="Summary paragraph (Optional)"
                className="w-full p-2.5 rounded-lg border text-xs outline-none resize-y"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <textarea
                rows={3}
                value={newPieceBulletsRaw}
                onChange={(e) => setNewPieceBulletsRaw(e.target.value)}
                placeholder="Bullets (one per line)"
                className="w-full p-2.5 rounded-lg border text-xs outline-none resize-y"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setNewPieceModalOpen(false)}
                  className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-8 px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Save to Bank &amp; Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Named Snapshots History Drawer */}
      {historyOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.45)" }}
          onClick={() => setHistoryOpen(false)}
        >
          <div
            className="w-full max-w-md h-full flex flex-col border-l shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between shrink-0"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-center gap-2">
                <History
                  className="w-4 h-4"
                  style={{ color: "var(--accent)" }}
                />
                <h3 className="text-sm font-semibold">Named Snapshots</h3>
              </div>
              <button
                type="button"
                onClick={() => setHistoryOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveSnapshot}
              className="p-4 border-b space-y-2 shrink-0"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="text"
                value={snapshotName}
                onChange={(e) => setSnapshotName(e.target.value)}
                placeholder="Snapshot name (e.g. Before 1-page cut)"
                className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={snapshotNote}
                  onChange={(e) => setSnapshotNote(e.target.value)}
                  placeholder="Optional note…"
                  className="flex-1 h-8 px-2.5 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <button
                  type="submit"
                  className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Save Snapshot
                </button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {resume.snapshots.length === 0 ? (
                <p
                  className="text-xs text-center py-8"
                  style={{ color: "var(--text-muted)" }}
                >
                  No snapshots saved yet. Save a checkpoint before making major
                  edits.
                </p>
              ) : (
                resume.snapshots.map((snap) => (
                  <div
                    key={snap.id}
                    className="p-3 rounded-xl border space-y-2"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {snap.name}
                        </div>
                        <div
                          className="text-[11px] font-mono-tabular"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {formatResumeCompactTime(snap.createdAt)}
                        </div>
                        {snap.note && (
                          <p
                            className="text-[11px] mt-1"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {snap.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateResume((prev) => ({
                              ...prev,
                              style: structuredCloneSafe(snap.style),
                              sections: structuredCloneSafe(snap.sections),
                              targetRole: snap.targetRole,
                              companyName: snap.companyName,
                              coverNote: snap.coverNote,
                            }));
                            setHistoryOpen(false);
                            onToast(`Restored snapshot "${snap.name}"`, "success");
                          }}
                          className="h-7 px-2.5 rounded-md border text-[11px] font-medium cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateResume((prev) => ({
                              ...prev,
                              snapshots: prev.snapshots.filter(
                                (s) => s.id !== snap.id,
                              ),
                            }))
                          }
                          className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                          style={{ color: "var(--danger)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
