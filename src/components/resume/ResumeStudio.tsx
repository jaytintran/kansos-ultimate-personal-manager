import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Briefcase,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Columns2,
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
  LayoutTemplate,
  ListTree,
  Maximize2,
  Minimize2,
  PanelLeft,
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
  ResumeHeaderVariant,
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
import {
  ResumePaperCanvas,
  type ResumeCanvasTarget,
} from "./ResumePaperCanvas";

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

type StudioFocusMode = "split" | "editor" | "preview";
type ZoomMode = "fit" | "75" | "100";
type TopPopover = "template" | "design" | "export" | null;
type ModalPanel = "job" | "snapshots" | null;

const SPLIT_STORAGE_KEY = "kanso_resume_studio_split_v1";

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

function loadSplitPercent(): number {
  if (typeof localStorage === "undefined") return 46;
  try {
    const raw = Number(localStorage.getItem(SPLIT_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= 32 && raw <= 66) return raw;
  } catch {
    // ignore
  }
  return 46;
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
  const [focusMode, setFocusMode] = useState<StudioFocusMode>("split");
  const [splitPercent, setSplitPercent] = useState<number>(loadSplitPercent);
  const [mobilePane, setMobilePane] = useState<"builder" | "preview">("builder");
  const [zoomMode, setZoomMode] = useState<ZoomMode>("fit");

  const [openPopover, setOpenPopover] = useState<TopPopover>(null);
  const [openModal, setOpenModal] = useState<ModalPanel>(null);
  const [sectionDrawerOpen, setSectionDrawerOpen] = useState(false);

  const [headerExpanded, setHeaderExpanded] = useState(false);
  const [headerLocalMode, setHeaderLocalMode] = useState(false);
  const [expandedEntryIds, setExpandedEntryIds] = useState<Set<string>>(
    () => new Set(),
  );
  // Track per-entry explicit sync mode ("bank" vs "local"). If entry has override, behaves as "local".
  const [entrySyncChoice, setEntrySyncChoice] = useState<
    Record<string, "bank" | "local">
  >({});
  const [savingVariantForId, setSavingVariantForId] = useState<string | null>(
    null,
  );
  const [newVariantName, setNewVariantName] = useState("");

  const [selectedTarget, setSelectedTarget] =
    useState<ResumeCanvasTarget | null>(null);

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

  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const previewViewportRef = useRef<HTMLDivElement | null>(null);
  const [previewContainerWidth, setPreviewContainerWidth] =
    useState<number>(680);
  const coverInputRef = useRef<HTMLInputElement | null>(null);
  const sectionDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const entryDomRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const headerDomRef = useRef<HTMLDivElement | null>(null);

  // Android Back unwinding
  useBackHandler(Boolean(openPopover), BACK_PRIORITY.POPOVER, () => {
    setOpenPopover(null);
  });
  useBackHandler(Boolean(linkingSectionId), BACK_PRIORITY.POPOVER, () => {
    setLinkingSectionId(null);
  });
  useBackHandler(Boolean(openModal), BACK_PRIORITY.MODAL, () => {
    setOpenModal(null);
  });
  useBackHandler(sectionDrawerOpen, BACK_PRIORITY.SHEET, () => {
    setSectionDrawerOpen(false);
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
  }, [mobilePane, focusMode, splitPercent]);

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

  // Resizable split drag handler
  const handleStartSplitDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;

    const onMove = (ev: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.max(32, Math.min(64, Math.round(pct * 10) / 10));
      setSplitPercent(clamped);
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setSplitPercent((cur) => {
        try {
          localStorage.setItem(SPLIT_STORAGE_KEY, String(cur));
        } catch {
          // ignore
        }
        return cur;
      });
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Interactive click from Live Preview Canvas
  const handleSelectHeaderFromCanvas = () => {
    setSelectedTarget({ kind: "header" });
    setHeaderExpanded(true);
    setMobilePane("builder");
    if (focusMode === "preview") setFocusMode("split");
    window.setTimeout(() => {
      headerDomRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "nearest",
      });
    }, 60);
  };

  const handleSelectEntryFromCanvas = (sectionId: string, entryId: string) => {
    setSelectedTarget({ kind: "entry", sectionId, entryId });
    setExpandedEntryIds((prev) => {
      const next = new Set(prev);
      next.add(entryId);
      return next;
    });
    setMobilePane("builder");
    if (focusMode === "preview") setFocusMode("split");
    window.setTimeout(() => {
      entryDomRefs.current[entryId]?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 60);
  };

  // Header editing (supports Update Bank vs This Resume Only)
  const isHeaderUsingLocalMode =
    headerLocalMode || Boolean(resolved.header?.isOverridden);

  const handleEditHeaderField = <
    K extends keyof ResumeHeaderOverride & keyof ResumeHeaderVariant,
  >(
    field: K,
    value: ResumeHeaderVariant[K],
  ) => {
    const headerSec = resolved.headerSection;
    const targetVariantId =
      headerSec?.headerVariantId || bank.defaultHeaderId || bank.headers[0]?.id;

    if (!isHeaderUsingLocalMode && targetVariantId) {
      const now = new Date().toISOString();
      onUpdateBank((prev) => ({
        ...prev,
        headers: prev.headers.map((h) =>
          h.id === targetVariantId
            ? { ...h, [field]: value, updatedAt: now }
            : h,
        ),
      }));
      return;
    }

    if (!headerSec) {
      const newSec: ResumeSectionInstance = {
        id: createResumeUid("rsec"),
        kind: "header",
        heading: "Header",
        visible: true,
        headerVariantId: targetVariantId,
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
    setHeaderLocalMode(false);
    if (!resolved.headerSection) return;
    updateSectionById(resolved.headerSection.id, (sec) => {
      const copy = { ...sec };
      delete copy.headerOverride;
      return copy;
    });
    onToast("Header synced back to Resume Bank profile", "neutral");
  };

  const handlePushHeaderToBank = () => {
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
    setHeaderLocalMode(false);
    onToast("Updated Header in Resume Bank across linked resumes", "success");
  };

  // Piece direct editing (Update Bank vs This Resume Only)
  const isEntryInLocalMode = (item: ResolvedResumeEntry) =>
    item.isBroken ||
    item.isOverridden ||
    entrySyncChoice[item.entry.id] === "local";

  const handleEditEntryFields = (
    sectionId: string,
    item: ResolvedResumeEntry,
    patch: {
      title?: string;
      subtitle?: string;
      location?: string;
      dateText?: string;
      url?: string;
      summary?: string;
      bullets?: ResumeBulletItem[];
      tags?: string[];
    },
  ) => {
    const localOnly = isEntryInLocalMode(item);

    if (!localOnly && item.bankItem && item.variant) {
      const now = new Date().toISOString();
      const bankItemId = item.bankItem.id;
      const variantId = item.variant.id;

      onUpdateBank((prev) => ({
        ...prev,
        items: prev.items.map((bi) => {
          if (bi.id !== bankItemId) return bi;
          const nextItem: ResumeBankItem = {
            ...bi,
            updatedAt: now,
            ...(patch.title !== undefined && !item.variant?.titleOverride
              ? { title: patch.title }
              : {}),
            ...(patch.subtitle !== undefined && !item.variant?.subtitleOverride
              ? { subtitle: patch.subtitle }
              : {}),
            ...(patch.location !== undefined
              ? { location: patch.location }
              : {}),
            ...(patch.dateText !== undefined && !item.variant?.dateTextOverride
              ? { dateText: patch.dateText }
              : {}),
            ...(patch.url !== undefined ? { url: patch.url } : {}),
            variants: bi.variants.map((v) => {
              if (v.id !== variantId) return v;
              return {
                ...v,
                updatedAt: now,
                ...(patch.title !== undefined && v.titleOverride !== undefined
                  ? { titleOverride: patch.title }
                  : {}),
                ...(patch.subtitle !== undefined &&
                v.subtitleOverride !== undefined
                  ? { subtitleOverride: patch.subtitle }
                  : {}),
                ...(patch.dateText !== undefined &&
                v.dateTextOverride !== undefined
                  ? { dateTextOverride: patch.dateText }
                  : {}),
                ...(patch.summary !== undefined ? { summary: patch.summary } : {}),
                ...(patch.bullets !== undefined ? { bullets: patch.bullets } : {}),
                ...(patch.tags !== undefined ? { tags: patch.tags } : {}),
              };
            }),
          };
          return nextItem;
        }),
      }));
      return;
    }

    // Write local override for This Resume Only
    updateEntryById(sectionId, item.entry.id, (entry) => ({
      ...entry,
      override: {
        ...(entry.override ?? {}),
        ...patch,
      },
    }));
  };

  const handleResetEntryOverride = (sectionId: string, entryId: string) => {
    setEntrySyncChoice((prev) => ({ ...prev, [entryId]: "bank" }));
    updateEntryById(sectionId, entryId, (entry) => {
      const next = { ...entry };
      delete next.override;
      return next;
    });
    onToast("Synced back to Resume Bank piece", "neutral");
  };

  const handlePushEntryOverrideToBank = (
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
          ...(ov?.title !== undefined && !item.variant?.titleOverride
            ? { title: ov.title }
            : {}),
          ...(ov?.subtitle !== undefined && !item.variant?.subtitleOverride
            ? { subtitle: ov.subtitle }
            : {}),
          ...(ov?.dateText !== undefined && !item.variant?.dateTextOverride
            ? { dateText: ov.dateText }
            : {}),
          location: ov?.location ?? bi.location,
          url: ov?.url ?? bi.url,
          updatedAt: now,
          variants: bi.variants.map((v) => {
            if (v.id !== variantId) return v;
            return {
              ...v,
              ...(ov?.title !== undefined && v.titleOverride !== undefined
                ? { titleOverride: ov.title }
                : {}),
              ...(ov?.subtitle !== undefined && v.subtitleOverride !== undefined
                ? { subtitleOverride: ov.subtitle }
                : {}),
              ...(ov?.dateText !== undefined && v.dateTextOverride !== undefined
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

    setEntrySyncChoice((prev) => ({ ...prev, [item.entry.id]: "bank" }));
    updateEntryById(sectionId, item.entry.id, (entry) => {
      const next = { ...entry };
      delete next.override;
      return next;
    });

    onToast("Updated Resume Bank variant across linked resumes", "success");
  };

  const handleSaveAsNewVariant = (
    sectionId: string,
    item: ResolvedResumeEntry,
  ) => {
    if (!item.bankItem) return;
    const name =
      newVariantName.trim() || `Variant ${item.bankItem.variants.length + 1}`;
    const newVarId = createResumeUid("var");
    const now = new Date().toISOString();
    const visibleBullets = item.bullets
      .filter((b) => !item.hiddenBulletIds.has(b.id))
      .map((b) => ({ id: createResumeUid("blt"), text: b.text }));

    const needsTitleOv = item.title !== item.bankItem.title;
    const needsSubOv = item.subtitle !== item.bankItem.subtitle;
    const needsDateOv = item.dateText !== item.bankItem.dateText;

    const bankItemId = item.bankItem.id;
    onUpdateBank((prev) => ({
      ...prev,
      items: prev.items.map((bi) =>
        bi.id === bankItemId
          ? {
              ...bi,
              updatedAt: now,
              variants: [
                ...bi.variants,
                {
                  id: newVarId,
                  name,
                  ...(needsTitleOv ? { titleOverride: item.title } : {}),
                  ...(needsSubOv ? { subtitleOverride: item.subtitle } : {}),
                  ...(needsDateOv ? { dateTextOverride: item.dateText } : {}),
                  summary: item.summary,
                  bullets: visibleBullets,
                  tags: [...item.tags],
                  updatedAt: now,
                },
              ],
            }
          : bi,
      ),
    }));

    setEntrySyncChoice((prev) => ({ ...prev, [item.entry.id]: "bank" }));
    updateEntryById(sectionId, item.entry.id, (entry) => {
      const copy = { ...entry, variantId: newVarId };
      delete copy.override;
      return copy;
    });

    setSavingVariantForId(null);
    setNewVariantName("");
    onToast(`Saved new variant "${name}" in Resume Bank`, "success");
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
    updateEntryById(sectionId, resolvedEntry.entry.id, (entry) => ({
      ...entry,
      override: {
        ...(entry.override ?? {}),
        hiddenBulletIds: Array.from(currentHidden),
      },
    }));
  };

  const handleLinkBankItem = (sectionId: string, bankItem: ResumeBankItem) => {
    const newEntry = buildResumeEntryFromBankItem(bankItem);
    updateSectionById(sectionId, (sec) => ({
      ...sec,
      visible: true,
      entries: [...sec.entries, newEntry],
    }));
    setLinkingSectionId(null);
    setExpandedEntryIds((prev) => new Set(prev).add(newEntry.id));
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
    onToast("Created piece in Resume Bank & linked to resume", "success");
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
      onToast("Clipboard unavailable — use Markdown export instead", "error");
    }
    setOpenPopover(null);
  };

  const handleDownloadMarkdown = () => {
    const md = formatResumeAsMarkdown(resolved, resume);
    const slug =
      resume.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "resume";
    downloadTextFile(`${slug}.md`, md, "text/markdown;charset=utf-8");
    setOpenPopover(null);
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
    setOpenPopover(null);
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
      {/* Focused Editor Header */}
      <header
        className="shrink-0 px-3 sm:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 relative z-30"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={onBackToShelf}
            className="h-8 px-2.5 rounded-lg border flex items-center gap-1.5 shrink-0 text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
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

          <input
            type="text"
            value={resume.title}
            onChange={(e) => onUpdateResume({ title: e.target.value })}
            className="min-w-0 flex-1 max-w-sm bg-transparent border border-transparent focus:border-[var(--border-strong)] focus:bg-[var(--bg-surface-subtle)] rounded-lg px-2 py-1 text-sm sm:text-base font-display font-bold outline-none truncate"
            style={{ color: "var(--text-primary)" }}
            aria-label="Resume title"
          />

          <select
            value={resume.status}
            onChange={(e) =>
              onUpdateResume({ status: e.target.value as ResumeStatus })
            }
            className="hidden sm:block h-8 px-2 rounded-lg border text-xs font-medium outline-none cursor-pointer"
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

        {/* Compact Top Toolbar */}
        <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
          {/* Template Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenPopover((p) => (p === "template" ? null : "template"))
              }
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor:
                  openPopover === "template"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  openPopover === "template"
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  openPopover === "template"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Template</span>
            </button>

            {openPopover === "template" && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setOpenPopover(null)}
                />
                <div
                  className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-full sm:mt-1.5 sm:w-80 rounded-xl border p-3 z-40 space-y-3"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="text-xs font-bold uppercase tracking-wider">
                    Visual Template
                  </div>
                  <div className="space-y-1.5">
                    {RESUME_TEMPLATE_OPTIONS.map((tpl) => {
                      const active = resume.style.templateId === tpl.id;
                      return (
                        <button
                          key={tpl.id}
                          type="button"
                          onClick={() => updateStyle({ templateId: tpl.id })}
                          className="w-full p-2 rounded-lg border text-left cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-surface-subtle)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          }}
                        >
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span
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
                          <div
                            className="text-[11px] leading-snug mt-0.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {tpl.tagline}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div
                    className="pt-2 border-t flex items-center justify-between gap-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <span
                      className="text-[11px] font-semibold"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Paper Size
                    </span>
                    <div className="flex items-center gap-1">
                      {(["a4", "letter"] as const).map((sz) => (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => updateStyle({ paperSize: sz })}
                          className="h-7 px-2.5 rounded-md border text-[11px] font-semibold uppercase cursor-pointer"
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
                </div>
              </>
            )}
          </div>

          {/* Typography & Design Popover */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenPopover((p) => (p === "design" ? null : "design"))
              }
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor:
                  openPopover === "design"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                borderColor:
                  openPopover === "design"
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                color:
                  openPopover === "design"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Design</span>
            </button>

            {openPopover === "design" && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setOpenPopover(null)}
                />
                <div
                  className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-14 sm:top-full sm:mt-1.5 sm:w-84 max-h-[78dvh] overflow-y-auto rounded-xl border p-3.5 z-40 space-y-3.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Typography &amp; Layout
                    </span>
                    <button
                      type="button"
                      onClick={() => setOpenPopover(null)}
                      className="p-1 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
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
                            className="w-5.5 h-5.5 rounded-full border transition-transform cursor-pointer"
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
                        className="w-6 h-6 rounded cursor-pointer border-0 bg-transparent p-0"
                        aria-label="Custom accent color"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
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
                        className="w-full h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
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
                    <div>
                      <label
                        className="block text-[11px] font-semibold mb-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Header Align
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

                  <div className="space-y-2 text-xs">
                    <div>
                      <div className="flex justify-between mb-0.5">
                        <span style={{ color: "var(--text-secondary)" }}>
                          Font Size
                        </span>
                        <span className="font-mono-tabular">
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
                      <div className="flex justify-between mb-0.5">
                        <span style={{ color: "var(--text-secondary)" }}>
                          Line Height
                        </span>
                        <span className="font-mono-tabular">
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
                      <div className="flex justify-between mb-0.5">
                        <span style={{ color: "var(--text-secondary)" }}>
                          Page Margin
                        </span>
                        <span className="font-mono-tabular">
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
                      <div className="flex justify-between mb-0.5">
                        <span style={{ color: "var(--text-secondary)" }}>
                          Section Gap
                        </span>
                        <span className="font-mono-tabular">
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

                  {/* Page Fit Quick Controls */}
                  <div
                    className="pt-2 border-t space-y-1.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold">Page Fit Assistant</span>
                      <span className="font-mono-tabular">
                        {measuredPageCount}p
                        {overflowPx > 0 ? ` (+${overflowPx}px)` : " (clean)"}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOneClickFit(1)}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <Minimize2 className="w-3 h-3" />
                        <span>Fit 1 Page</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOneClickFit(2)}
                        className="h-7 px-2.5 rounded-lg border text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <Minimize2 className="w-3 h-3" />
                        <span>Fit 2 Pages</span>
                      </button>
                      {fitUndoStyle && (
                        <button
                          type="button"
                          onClick={handleUndoFit}
                          className="h-7 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{
                            borderColor: "var(--accent)",
                            color: "var(--accent)",
                          }}
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Undo</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Custom Shelf Cover */}
                  <div
                    className="pt-2 border-t space-y-1.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <div className="text-[11px] font-semibold">
                      Shelf Book Cover (Local Only)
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
                        className="h-7.5 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ borderColor: "var(--border-subtle)" }}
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
                          className="h-7.5 px-2 rounded-lg border text-[11px] cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--danger)",
                          }}
                        >
                          Reset Cover
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Page Fit Status Pill */}
          <div
            className="hidden md:flex items-center gap-1.5 px-2.5 h-8 rounded-lg border text-xs font-mono-tabular"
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
              {measuredPageCount} {measuredPageCount === 1 ? "pg" : "pgs"}
            </span>
            {overflowPx > 0 && (
              <>
                <span className="opacity-60">+{overflowPx}px</span>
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

          {/* Job & Snapshots Modals */}
          <button
            type="button"
            onClick={() => setOpenModal("job")}
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title="Job target details & tags"
          >
            <Briefcase className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Job Info</span>
          </button>

          <button
            type="button"
            onClick={() => setOpenModal("snapshots")}
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title="Version snapshots"
          >
            <History className="w-3.5 h-3.5" />
            <span className="font-mono-tabular">{resume.snapshots.length}</span>
          </button>

          <button
            type="button"
            onClick={onOpenCareerBank}
            className="hidden sm:inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border text-xs font-semibold hover:bg-[var(--bg-surface-subtle)] cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
            title="Open Resume Bank directory"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Resume Bank</span>
          </button>

          {/* Desktop Focus Mode Segmented Switch */}
          <div
            className="hidden lg:inline-flex items-center p-0.5 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
            role="tablist"
            aria-label="Workspace focus mode"
          >
            {(
              [
                { id: "split", label: "Split", icon: Columns2 },
                { id: "editor", label: "Editor", icon: PanelLeft },
                { id: "preview", label: "Preview", icon: Maximize2 },
              ] as const
            ).map((fm) => {
              const Icon = fm.icon;
              const active = focusMode === fm.id;
              return (
                <button
                  key={fm.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setFocusMode(fm.id)}
                  className="h-6.5 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: active
                      ? "var(--bg-surface)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-muted)",
                  }}
                  title={`${fm.label} mode`}
                >
                  <Icon className="w-3 h-3" />
                  <span className="hidden xl:inline">{fm.label}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => onPrintResume(resume)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg)",
            }}
          >
            <Printer className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Print / PDF</span>
          </button>

          {/* Export Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() =>
                setOpenPopover((p) => (p === "export" ? null : "export"))
              }
              className="inline-flex items-center gap-1 h-8 px-2 rounded-lg border text-xs font-semibold hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
              aria-label="More export and resume actions"
            >
              <Download className="w-3.5 h-3.5" />
              <ChevronDown className="w-3 h-3" />
            </button>

            {openPopover === "export" && (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setOpenPopover(null)}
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
                      setOpenPopover(null);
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
                      setOpenPopover(null);
                      setOpenModal("job");
                    }}
                    className="sm:hidden w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    <span>Job Info &amp; Tags</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPopover(null);
                      setOpenModal("snapshots");
                    }}
                    className="sm:hidden w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <History className="w-3.5 h-3.5" />
                    <span>Snapshots ({resume.snapshots.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenPopover(null);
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
                      setOpenPopover(null);
                      onOpenCareerBank();
                    }}
                    className="sm:hidden w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium hover:bg-[var(--bg-surface-subtle)] text-left cursor-pointer"
                  >
                    <Layers className="w-3.5 h-3.5" />
                    <span>Open Resume Bank</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Top Editor | Preview Toggle */}
      <div
        className="lg:hidden shrink-0 px-3 py-2 border-b flex items-center gap-2"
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
            Editor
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
      </div>

      {/* Main Workspace: Resizable Split / Focus Mode */}
      <div
        ref={splitContainerRef}
        className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden"
      >
        {/* Left / Direct Builder Pane */}
        <section
          className={`min-h-0 flex-col overflow-hidden ${
            mobilePane === "builder" ? "flex flex-1" : "hidden"
          } ${focusMode === "preview" ? "lg:hidden" : "lg:flex"} ${
            focusMode === "editor" ? "lg:flex-1" : "lg:flex-none"
          }`}
          style={{
            backgroundColor: "var(--bg-canvas)",
            width:
              focusMode === "split" &&
              typeof window !== "undefined" &&
              window.innerWidth >= 1024
                ? `${splitPercent}%`
                : undefined,
            flexBasis: focusMode === "split" ? `${splitPercent}%` : undefined,
          }}
        >
          <div className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-4">
            <div
              className={`space-y-3 ${
                focusMode === "editor" ? "max-w-3xl mx-auto" : ""
              }`}
            >
              {/* Local overrides / detached status strip */}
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
                      `${resolved.overrideCount} resume-only ${resolved.overrideCount === 1 ? "override" : "overrides"}`}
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
                    Open Resume Bank
                  </button>
                </div>
              )}

              {/* Header & Identity Card */}
              <div
                ref={headerDomRef}
                className="rounded-xl border p-3 space-y-2.5 transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor:
                    selectedTarget?.kind === "header"
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setHeaderExpanded((v) => !v)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    {headerExpanded ? (
                      <ChevronDown className="w-4 h-4 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 shrink-0" />
                    )}
                    <span className="text-xs font-bold uppercase tracking-wider">
                      Header &amp; Identity
                    </span>
                    {resolved.header?.isOverridden && (
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: "var(--accent)" }}
                      >
                        · This Resume Only
                      </span>
                    )}
                  </button>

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
                    className="pt-2.5 border-t space-y-2.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {/* Header Sync Mode Switch */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div
                        className="inline-flex items-center p-0.5 rounded-lg border"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            if (resolved.header?.isOverridden) {
                              handleResetHeaderOverride();
                            } else {
                              setHeaderLocalMode(false);
                            }
                          }}
                          className="h-6 px-2 rounded-md font-medium cursor-pointer"
                          style={{
                            backgroundColor: !isHeaderUsingLocalMode
                              ? "var(--bg-surface)"
                              : "transparent",
                            color: !isHeaderUsingLocalMode
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          Update Bank
                        </button>
                        <button
                          type="button"
                          onClick={() => setHeaderLocalMode(true)}
                          className="h-6 px-2 rounded-md font-medium cursor-pointer"
                          style={{
                            backgroundColor: isHeaderUsingLocalMode
                              ? "var(--bg-surface)"
                              : "transparent",
                            color: isHeaderUsingLocalMode
                              ? "var(--accent)"
                              : "var(--text-muted)",
                          }}
                        >
                          This Resume Only
                        </button>
                      </div>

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
                            onClick={handlePushHeaderToBank}
                            className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            <UploadCloud className="w-3 h-3" />
                            <span>Push to Bank</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(
                        [
                          ["fullName", "Full Name"],
                          ["headline", "Headline / Role"],
                          ["email", "Email"],
                          ["phone", "Phone"],
                          ["location", "Location"],
                          ["website", "Website"],
                        ] as const
                      ).map(([field, placeholder]) => (
                        <input
                          key={field}
                          type="text"
                          value={resolved.header?.[field] ?? ""}
                          onChange={(e) =>
                            handleEditHeaderField(field, e.target.value)
                          }
                          placeholder={placeholder}
                          className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                      ))}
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
                      opacity: sec.visible ? 1 : 0.7,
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
                        onClick={() => reorderBodySections(secIdx, secIdx - 1)}
                        disabled={secIdx === 0}
                        className="p-1 rounded hover:bg-[var(--bg-surface-subtle)] disabled:opacity-30 cursor-pointer"
                        aria-label="Move section up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => reorderBodySections(secIdx, secIdx + 1)}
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
                        title="Remove section from this resume (Resume Bank stays intact)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Section Entries */}
                    <div className="space-y-2">
                      {resolvedSec.entries.map((item, entryIdx) => {
                        const expanded = expandedEntryIds.has(item.entry.id);
                        const variants = item.bankItem?.variants ?? [];
                        const localMode = isEntryInLocalMode(item);
                        const isCanvasSelected =
                          selectedTarget?.kind === "entry" &&
                          selectedTarget.entryId === item.entry.id;

                        return (
                          <div
                            key={item.entry.id}
                            ref={(el) => {
                              entryDomRefs.current[item.entry.id] = el;
                            }}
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
                            className="rounded-lg border p-2.5 space-y-2 transition-colors"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: isCanvasSelected
                                ? "var(--accent)"
                                : item.isOverridden
                                  ? "color-mix(in srgb, var(--accent) 45%, var(--border-subtle))"
                                  : "var(--border-subtle)",
                              opacity: item.entry.visible ? 1 : 0.62,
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
                                  onClick={() => {
                                    setSelectedTarget({
                                      kind: "entry",
                                      sectionId: sec.id,
                                      entryId: item.entry.id,
                                    });
                                    toggleEntryExpanded(item.entry.id);
                                  }}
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
                                        Detached piece (missing from Bank)
                                      </span>
                                    ) : item.isOverridden ? (
                                      <span style={{ color: "var(--accent)" }}>
                                        This Resume Only · {item.variantName}
                                      </span>
                                    ) : (
                                      <span>
                                        Live-linked · {item.variantName}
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
                                  aria-label="Move piece up"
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
                                  aria-label="Move piece down"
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
                                      ? "Hide piece"
                                      : "Show piece"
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
                                  title={expanded ? "Collapse" : "Edit piece"}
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

                            {/* Compact Variant Switcher Pills + Quick Save as Variant */}
                            {!item.isBroken &&
                              (variants.length > 1 || expanded) && (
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
                                        className="px-2 py-0.5 rounded-full text-[10.5px] font-medium border cursor-pointer"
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

                                  {expanded &&
                                    (savingVariantForId === item.entry.id ? (
                                      <div className="inline-flex items-center gap-1">
                                        <input
                                          type="text"
                                          value={newVariantName}
                                          onChange={(e) =>
                                            setNewVariantName(e.target.value)
                                          }
                                          onKeyDown={(e) => {
                                            if (e.key === "Enter") {
                                              handleSaveAsNewVariant(
                                                sec.id,
                                                item,
                                              );
                                            }
                                            if (e.key === "Escape") {
                                              setSavingVariantForId(null);
                                            }
                                          }}
                                          placeholder="Variant name…"
                                          autoFocus
                                          className="h-6 px-2 rounded border text-[11px] w-28 outline-none"
                                          style={{
                                            backgroundColor: "var(--bg-surface)",
                                            borderColor: "var(--accent)",
                                          }}
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleSaveAsNewVariant(sec.id, item)
                                          }
                                          className="h-6 px-2 rounded text-[10.5px] font-semibold cursor-pointer"
                                          style={{
                                            backgroundColor: "var(--accent)",
                                            color: "var(--accent-fg)",
                                          }}
                                        >
                                          Save
                                        </button>
                                      </div>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSavingVariantForId(item.entry.id);
                                          setNewVariantName(
                                            `Variant ${variants.length + 1}`,
                                          );
                                        }}
                                        className="px-2 py-0.5 rounded-full border border-dashed text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                                        style={{
                                          borderColor: "var(--border-subtle)",
                                          color: "var(--text-muted)",
                                        }}
                                      >
                                        <Copy className="w-2.5 h-2.5" />
                                        <span>Save as new variant</span>
                                      </button>
                                    ))}
                                </div>
                              )}

                            {/* Expanded Direct Inline Piece Editor */}
                            {expanded && (
                              <div
                                className="pt-2.5 border-t space-y-2.5"
                                style={{
                                  borderColor: "var(--border-subtle)",
                                }}
                              >
                                {/* Sync Mode Toggle Bar */}
                                {!item.isBroken && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                                    <div
                                      className="inline-flex items-center p-0.5 rounded-lg border"
                                      style={{
                                        backgroundColor: "var(--bg-surface)",
                                        borderColor: "var(--border-subtle)",
                                      }}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (item.isOverridden) {
                                            handlePushEntryOverrideToBank(
                                              sec.id,
                                              item,
                                            );
                                          } else {
                                            setEntrySyncChoice((prev) => ({
                                              ...prev,
                                              [item.entry.id]: "bank",
                                            }));
                                          }
                                        }}
                                        className="h-6 px-2 rounded-md font-medium cursor-pointer"
                                        style={{
                                          backgroundColor: !localMode
                                            ? "var(--accent-soft)"
                                            : "transparent",
                                          color: !localMode
                                            ? "var(--accent)"
                                            : "var(--text-muted)",
                                        }}
                                        title={
                                          item.isOverridden
                                            ? "Commit resume edits to Resume Bank"
                                            : "Direct edits update Resume Bank & linked resumes"
                                        }
                                      >
                                        Update Bank
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setEntrySyncChoice((prev) => ({
                                            ...prev,
                                            [item.entry.id]: "local",
                                          }))
                                        }
                                        className="h-6 px-2 rounded-md font-medium cursor-pointer"
                                        style={{
                                          backgroundColor: localMode
                                            ? "var(--accent-soft)"
                                            : "transparent",
                                          color: localMode
                                            ? "var(--accent)"
                                            : "var(--text-muted)",
                                        }}
                                        title="Customize only on this resume without changing Resume Bank"
                                      >
                                        This Resume Only
                                      </button>
                                    </div>

                                    {item.isOverridden && (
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
                                          <span>Reset to Bank</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handlePushEntryOverrideToBank(
                                              sec.id,
                                              item,
                                            )
                                          }
                                          className="inline-flex items-center gap-1 font-semibold hover:underline cursor-pointer"
                                          style={{ color: "var(--accent)" }}
                                        >
                                          <UploadCloud className="w-3 h-3" />
                                          <span>Push to Bank</span>
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    type="text"
                                    value={item.title}
                                    onChange={(e) =>
                                      handleEditEntryFields(sec.id, item, {
                                        title: e.target.value,
                                      })
                                    }
                                    placeholder="Title / Role"
                                    className="h-8 px-2.5 rounded-lg border text-xs font-medium outline-none focus:border-[var(--accent)]"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />
                                  <input
                                    type="text"
                                    value={item.subtitle}
                                    onChange={(e) =>
                                      handleEditEntryFields(sec.id, item, {
                                        subtitle: e.target.value,
                                      })
                                    }
                                    placeholder="Company / Organization"
                                    className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />
                                  <input
                                    type="text"
                                    value={item.location}
                                    onChange={(e) =>
                                      handleEditEntryFields(sec.id, item, {
                                        location: e.target.value,
                                      })
                                    }
                                    placeholder="Location"
                                    className="h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />
                                  <input
                                    type="text"
                                    value={item.dateText}
                                    onChange={(e) =>
                                      handleEditEntryFields(sec.id, item, {
                                        dateText: e.target.value,
                                      })
                                    }
                                    placeholder="Date range"
                                    className="h-8 px-2.5 rounded-lg border text-xs font-mono-tabular outline-none focus:border-[var(--accent)]"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />
                                </div>

                                <textarea
                                  rows={sec.kind === "summary" ? 3 : 2}
                                  value={item.summary}
                                  onChange={(e) =>
                                    handleEditEntryFields(sec.id, item, {
                                      summary: e.target.value,
                                    })
                                  }
                                  placeholder="Summary paragraph (optional)"
                                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs outline-none resize-y focus:border-[var(--accent)]"
                                  style={{
                                    backgroundColor: "var(--bg-surface)",
                                    borderColor: "var(--border-subtle)",
                                  }}
                                />

                                {/* Bullets (skip UI clutter for summary/skills unless already populated) */}
                                {(sec.kind !== "summary" &&
                                  sec.kind !== "skills") ||
                                item.bullets.length > 0 ? (
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between">
                                      <span
                                        className="text-[11px] font-semibold"
                                        style={{ color: "var(--text-muted)" }}
                                      >
                                        Bullets ({item.bullets.length})
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleEditEntryFields(sec.id, item, {
                                            bullets: [
                                              ...item.bullets,
                                              {
                                                id: createResumeUid("blt"),
                                                text: "",
                                              },
                                            ],
                                          })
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
                                              handleEditEntryFields(
                                                sec.id,
                                                item,
                                                {
                                                  bullets: reorderList(
                                                    item.bullets,
                                                    dragBulletInfo.index,
                                                    bIdx,
                                                  ),
                                                },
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
                                              handleEditEntryFields(
                                                sec.id,
                                                item,
                                                {
                                                  bullets: item.bullets.map(
                                                    (x) =>
                                                      x.id === b.id
                                                        ? {
                                                            ...x,
                                                            text: e.target
                                                              .value,
                                                          }
                                                        : x,
                                                  ),
                                                },
                                              )
                                            }
                                            placeholder="Impact bullet…"
                                            className="flex-1 px-2 py-1 rounded-md border text-xs outline-none resize-y focus:border-[var(--accent)]"
                                            style={{
                                              backgroundColor:
                                                "var(--bg-surface)",
                                              borderColor:
                                                "var(--border-subtle)",
                                            }}
                                          />
                                          <div className="flex flex-col gap-0.5 pt-0.5 shrink-0">
                                            <button
                                              type="button"
                                              disabled={bIdx === 0}
                                              onClick={() =>
                                                handleEditEntryFields(
                                                  sec.id,
                                                  item,
                                                  {
                                                    bullets: reorderList(
                                                      item.bullets,
                                                      bIdx,
                                                      bIdx - 1,
                                                    ),
                                                  },
                                                )
                                              }
                                              className="p-0.5 rounded hover:bg-[var(--bg-surface)] disabled:opacity-25 cursor-pointer"
                                              aria-label="Move bullet up"
                                            >
                                              <ArrowUp className="w-3 h-3" />
                                            </button>
                                            <button
                                              type="button"
                                              disabled={
                                                bIdx === item.bullets.length - 1
                                              }
                                              onClick={() =>
                                                handleEditEntryFields(
                                                  sec.id,
                                                  item,
                                                  {
                                                    bullets: reorderList(
                                                      item.bullets,
                                                      bIdx,
                                                      bIdx + 1,
                                                    ),
                                                  },
                                                )
                                              }
                                              className="p-0.5 rounded hover:bg-[var(--bg-surface)] disabled:opacity-25 cursor-pointer"
                                              aria-label="Move bullet down"
                                            >
                                              <ArrowDown className="w-3 h-3" />
                                            </button>
                                          </div>
                                          <div className="flex flex-col gap-0.5 pt-0.5 shrink-0">
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleToggleBulletVisible(
                                                  sec.id,
                                                  item,
                                                  b.id,
                                                )
                                              }
                                              className="p-0.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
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
                                                handleEditEntryFields(
                                                  sec.id,
                                                  item,
                                                  {
                                                    bullets:
                                                      item.bullets.filter(
                                                        (x) => x.id !== b.id,
                                                      ),
                                                  },
                                                )
                                              }
                                              className="p-0.5 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--danger)] cursor-pointer"
                                              title="Delete bullet"
                                            >
                                              <Trash2 className="w-3 h-3" />
                                            </button>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                ) : null}

                                {/* Tags / Skills */}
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
                                      handleEditEntryFields(sec.id, item, {
                                        tags: e.target.value
                                          .split(",")
                                          .map((s) => s.trim())
                                          .filter(Boolean),
                                      })
                                    }
                                    placeholder="TypeScript, React, Systems"
                                    className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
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
                    <div className="flex flex-wrap items-center gap-3 pt-0.5">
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
                        <span>Link from Bank</span>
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
                            Select from Resume Bank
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
                            No pieces in Resume Bank yet. Click &ldquo;New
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
                                  className="text-[10px] font-mono-tabular shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {bi.variants.length}v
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
                            Create &amp; Link New Piece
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
                          Save to Bank &amp; Link
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}

              {/* + Add Section Button */}
              <div>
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
            </div>
          </div>
        </section>

        {/* Draggable Desktop Split Divider */}
        {focusMode === "split" && (
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize editor and preview panes"
            onPointerDown={handleStartSplitDrag}
            onDoubleClick={() => {
              setSplitPercent(46);
              try {
                localStorage.setItem(SPLIT_STORAGE_KEY, "46");
              } catch {
                // ignore
              }
            }}
            className="hidden lg:flex w-1.5 shrink-0 cursor-col-resize items-center justify-center group hover:bg-[var(--accent-soft)] transition-colors border-x"
            style={{
              backgroundColor: "var(--bg-surface-subtle)",
              borderColor: "var(--border-subtle)",
            }}
            title="Drag to resize · Double-click to reset"
          >
            <span
              className="w-0.5 h-8 rounded-full opacity-50 group-hover:opacity-100"
              style={{ backgroundColor: "var(--border-strong)" }}
            />
          </div>
        )}

        {/* Right Interactive Live Paper Preview Desk */}
        <section
          className={`min-h-0 flex-1 flex-col overflow-hidden ${
            mobilePane === "preview" ? "flex" : "hidden"
          } ${focusMode === "editor" ? "lg:hidden" : "lg:flex"}`}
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
            <div className="flex items-center gap-2 text-xs min-w-0">
              <span
                className="font-semibold truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {paper.label}
              </span>
              <span
                className="hidden xl:inline text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                · Click any piece on page to edit
              </span>
              {overflowPx > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium shrink-0"
                  style={{ color: "var(--warning)" }}
                >
                  <AlertTriangle className="w-3 h-3" />
                  <span>Page {measuredPageCount}</span>
                </span>
              )}
            </div>

            <div
              className="flex items-center p-0.5 rounded-lg border shrink-0"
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
                  className="h-6 px-2 rounded-md text-[11px] font-mono-tabular font-medium cursor-pointer"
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
            onClick={() => setSelectedTarget(null)}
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
                  interactive
                  selectedTarget={selectedTarget}
                  onSelectHeader={handleSelectHeaderFromCanvas}
                  onSelectEntry={handleSelectEntryFromCanvas}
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

      {/* Compact Mobile Bottom Action Bar */}
      <nav
        aria-label="Mobile resume quick actions"
        className="lg:hidden shrink-0 border-t px-2 py-1.5 pb-safe grid grid-cols-4 gap-1"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => setSectionDrawerOpen(true)}
          className="h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
        >
          <ListTree className="w-3.5 h-3.5" />
          <span>Sections</span>
        </button>
        <button
          type="button"
          onClick={() =>
            setOpenPopover((p) => (p === "design" ? null : "design"))
          }
          className="h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{ color: "var(--text-secondary)" }}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Design</span>
        </button>
        <button
          type="button"
          onClick={() => handleOneClickFit(1)}
          className="h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{
            color:
              measuredPageCount > 1
                ? "var(--warning)"
                : "var(--text-secondary)",
          }}
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>Fit 1p ({measuredPageCount}p)</span>
        </button>
        <button
          type="button"
          onClick={() => void handleCopyPlainText()}
          className="h-9 rounded-lg flex flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
          style={{ color: "var(--accent)" }}
        >
          <Copy className="w-3.5 h-3.5" />
          <span>Copy Text</span>
        </button>
      </nav>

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
                  className="text-[11px] font-mono-tabular"
                  style={{ color: "var(--text-muted)" }}
                >
                  {s.entries.length}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Job Details & Tags Modal */}
      {openModal === "job" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.48)" }}
          onClick={() => setOpenModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border overflow-hidden shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Job Targeting and Metadata"
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="text-sm font-semibold flex items-center gap-2">
                <Briefcase
                  className="w-4 h-4"
                  style={{ color: "var(--accent)" }}
                />
                <span>Job Targeting &amp; Notes</span>
              </span>
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                className="p-1 rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[78dvh] overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span
                    className="text-[11px] font-semibold block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Target Role
                  </span>
                  <input
                    type="text"
                    value={resume.targetRole}
                    onChange={(e) =>
                      onUpdateResume({ targetRole: e.target.value })
                    }
                    placeholder="e.g. Staff Product Engineer"
                    className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </label>
                <label className="space-y-1">
                  <span
                    className="text-[11px] font-semibold block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Company Name
                  </span>
                  <input
                    type="text"
                    value={resume.companyName}
                    onChange={(e) =>
                      onUpdateResume({ companyName: e.target.value })
                    }
                    placeholder="e.g. Stripe"
                    className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span
                    className="text-[11px] font-semibold block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Application Status
                  </span>
                  <select
                    value={resume.status}
                    onChange={(e) =>
                      onUpdateResume({ status: e.target.value as ResumeStatus })
                    }
                    className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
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
                </label>

                <label className="space-y-1">
                  <span
                    className="text-[11px] font-semibold block"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Job Posting URL
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="url"
                      value={resume.jobUrl ?? ""}
                      onChange={(e) =>
                        onUpdateResume({ jobUrl: e.target.value })
                      }
                      placeholder="https://…"
                      className="min-w-0 flex-1 h-8.5 px-2.5 rounded-lg border text-xs outline-none"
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
                          className="h-8.5 w-8.5 rounded-lg border flex items-center justify-center shrink-0 hover:bg-[var(--bg-surface-subtle)]"
                          style={{ borderColor: "var(--border-subtle)" }}
                          title="Open job posting"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                  </div>
                </label>
              </div>

              <label className="block space-y-1">
                <span
                  className="text-[11px] font-semibold block"
                  style={{ color: "var(--text-muted)" }}
                >
                  Shelf Tags (comma-separated)
                </span>
                <input
                  type="text"
                  value={(resume.tags ?? []).join(", ")}
                  onChange={(e) =>
                    onUpdateResume({
                      tags: e.target.value
                        .split(",")
                        .map((t) => t.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Fintech, Remote, ATS"
                  className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </label>

              <label className="block space-y-1">
                <span
                  className="text-[11px] font-semibold block"
                  style={{ color: "var(--text-muted)" }}
                >
                  Tailored Cover Note / Interview Prep
                </span>
                <textarea
                  rows={4}
                  value={resume.coverNote ?? ""}
                  onChange={(e) =>
                    onUpdateResume({ coverNote: e.target.value })
                  }
                  placeholder="Key requirements from the job description, referral contact, or tailored talking points…"
                  className="w-full px-3 py-2 rounded-lg border text-xs outline-none resize-y"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </label>

              <div
                className="pt-2 border-t flex items-center justify-between"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <span
                  className="text-xs"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {resume.archived
                    ? "Archived on shelf"
                    : "Active on Resumes shelf"}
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
                      <span>Restore</span>
                    </>
                  ) : (
                    <>
                      <Archive className="w-3.5 h-3.5" />
                      <span>Archive</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Named Snapshots Modal */}
      {openModal === "snapshots" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.48)" }}
          onClick={() => setOpenModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border overflow-hidden shadow-xl"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
              color: "var(--text-primary)",
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Resume Version Snapshots"
          >
            <div
              className="px-4 py-3 border-b flex items-center justify-between"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="text-sm font-semibold flex items-center gap-2">
                <History
                  className="w-4 h-4"
                  style={{ color: "var(--accent)" }}
                />
                <span>Named Snapshots ({resume.snapshots.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setOpenModal(null)}
                className="p-1 rounded-lg hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3 max-h-[78dvh] overflow-y-auto">
              <form
                onSubmit={handleSaveSnapshot}
                className="rounded-xl border p-3 space-y-2"
                style={{
                  backgroundColor: "var(--bg-surface-subtle)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <input
                  type="text"
                  value={snapshotName}
                  onChange={(e) => setSnapshotName(e.target.value)}
                  placeholder={`e.g. Submitted v${resume.snapshots.length + 1}`}
                  className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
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
                    backgroundColor: "var(--bg-surface)",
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
                  className="py-6 text-center text-xs"
                  style={{ color: "var(--text-muted)" }}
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
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">
                          {snap.name}
                        </div>
                        <div
                          className="text-[11px] font-mono-tabular"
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
                          className="h-7 px-2.5 rounded-lg border text-xs font-semibold hover:bg-[var(--bg-surface)] cursor-pointer"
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
          </div>
        </div>
      )}
    </div>
  );
};
