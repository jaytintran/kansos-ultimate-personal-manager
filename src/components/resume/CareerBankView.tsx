import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  ClipboardPaste,
  Copy,
  ExternalLink,
  Layers,
  Link2,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  Upload,
  UserCheck,
  X,
} from "lucide-react";
import type {
  ResumeBankItem,
  ResumeBankItemKind,
  ResumeBankItemVariant,
  ResumeCareerBank,
  ResumeHeaderVariant,
  ResumeRecord,
} from "../../types/resume";
import { parsePlainTextToResumeDraft } from "../../lib/resumeImportExport";
import {
  BANK_KIND_META,
  createResumeUid,
  getHeaderVariantUsageCount,
  getResumesUsingBankItem,
  RESUME_STATUS_MAP,
  structuredCloneSafe,
} from "../../lib/resumeUtils";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";

interface CareerBankViewProps {
  bank: ResumeCareerBank;
  resumes: ResumeRecord[];
  onUpdateBank: (updater: (prev: ResumeCareerBank) => ResumeCareerBank) => void;
  onOpenResume: (resumeId: string) => void;
  onOpenImport?: () => void;
  createTrigger?: number;
  onToast?: (message: string, tone?: "success" | "error" | "neutral") => void;
}

type CategoryFilter =
  | { type: "all" }
  | { type: "headers" }
  | { type: "kind"; kind: ResumeBankItemKind; customSectionId?: string };

const STANDARD_KINDS: Array<Exclude<ResumeBankItemKind, "custom">> = [
  "summary",
  "experience",
  "projects",
  "skills",
  "education",
  "certifications",
  "awards",
  "links",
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

export const CareerBankView: React.FC<CareerBankViewProps> = ({
  bank,
  resumes,
  onUpdateBank,
  onOpenResume,
  onOpenImport,
  createTrigger = 0,
  onToast,
}) => {
  const [filter, setFilter] = useState<CategoryFilter>({ type: "all" });
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    () => bank.items[0]?.id ?? null,
  );
  const [selectedHeaderId, setSelectedHeaderId] = useState<string | null>(
    () => bank.defaultHeaderId || bank.headers[0]?.id || null,
  );
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<
    Record<string, string>
  >({});

  // Mobile List | Edit tab
  const [mobilePane, setMobilePane] = useState<"list" | "edit">("list");

  // Quick-add bar state
  const [quickTitle, setQuickTitle] = useState("");
  const [quickKind, setQuickKind] = useState<
    Exclude<ResumeBankItemKind, "custom">
  >("experience");
  const quickInputRef = useRef<HTMLInputElement | null>(null);

  // Inline modals / popovers
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteRawText, setPasteRawText] = useState("");
  const [usagePopoverOpen, setUsagePopoverOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [addingCustomSec, setAddingCustomSec] = useState(false);
  const [newCustomLabel, setNewCustomLabel] = useState("");
  const [renamingVariantId, setRenamingVariantId] = useState<string | null>(
    null,
  );
  const [variantNameDraft, setVariantNameDraft] = useState("");
  const [newTagInput, setNewTagInput] = useState("");

  useBackHandler(pasteModalOpen, BACK_PRIORITY.MODAL, () =>
    setPasteModalOpen(false),
  );
  useBackHandler(usagePopoverOpen, BACK_PRIORITY.POPOVER, () =>
    setUsagePopoverOpen(false),
  );

  // Trigger quick-add focus when header "+ New Piece" button is pressed
  useEffect(() => {
    if (createTrigger === 0) return;
    if (filter.type === "headers") {
      setFilter({ type: "all" });
    }
    setMobilePane("list");
    window.setTimeout(() => quickInputRef.current?.focus(), 40);
  }, [createTrigger, filter.type]);

  // Sync quickKind when switching category filter
  useEffect(() => {
    if (filter.type === "kind" && filter.kind !== "custom") {
      setQuickKind(filter.kind);
    }
  }, [filter]);

  // Collect all tags across all bank items
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of bank.items) {
      const seen = new Set<string>();
      for (const v of item.variants) {
        for (const t of v.tags) {
          const clean = t.trim();
          if (clean && !seen.has(clean)) {
            seen.add(clean);
            counts.set(clean, (counts.get(clean) ?? 0) + 1);
          }
        }
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [bank.items]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bank.items.filter((item) => {
      if (filter.type === "kind") {
        if (item.kind !== filter.kind) return false;
        if (
          filter.kind === "custom" &&
          filter.customSectionId &&
          item.customSectionId !== filter.customSectionId
        ) {
          return false;
        }
      }
      if (activeTag) {
        const hasTag = item.variants.some((v) =>
          v.tags.some((t) => t.toLowerCase() === activeTag.toLowerCase()),
        );
        if (!hasTag) return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.variants.some(
          (v) =>
            v.summary.toLowerCase().includes(q) ||
            v.bullets.some((b) => b.text.toLowerCase().includes(q)) ||
            v.tags.some((t) => t.toLowerCase().includes(q)),
        )
      );
    });
  }, [bank.items, filter, activeTag, search]);

  const selectedItem = useMemo(
    () => bank.items.find((i) => i.id === selectedItemId) ?? null,
    [bank.items, selectedItemId],
  );

  const selectedHeader = useMemo(
    () =>
      bank.headers.find((h) => h.id === selectedHeaderId) ??
      bank.headers[0] ??
      null,
    [bank.headers, selectedHeaderId],
  );

  const activeVariant = useMemo(() => {
    if (!selectedItem) return null;
    const chosenId =
      selectedVariantByItem[selectedItem.id] || selectedItem.defaultVariantId;
    return (
      selectedItem.variants.find((v) => v.id === chosenId) ??
      selectedItem.variants[0] ??
      null
    );
  }, [selectedItem, selectedVariantByItem]);

  useEffect(() => {
    setUsagePopoverOpen(false);
    setConfirmDeleteId(null);
    setRenamingVariantId(null);
    setNewTagInput("");
  }, [selectedItemId]);

  const activeItemResumes = useMemo(() => {
    if (!selectedItem) return [];
    return getResumesUsingBankItem(selectedItem.id, resumes);
  }, [selectedItem, resumes]);

  const createNewPiece = (
    title: string,
    kind: ResumeBankItemKind,
    customSectionId?: string,
  ) => {
    const now = new Date().toISOString();
    const varId = createResumeUid("var");
    const newItem: ResumeBankItem = {
      id: createResumeUid("bit"),
      kind,
      ...(customSectionId ? { customSectionId } : {}),
      title: title.trim() || `New ${BANK_KIND_META[kind].label}`,
      subtitle: "",
      location: "",
      dateText: "",
      defaultVariantId: varId,
      createdAt: now,
      updatedAt: now,
      variants: [
        {
          id: varId,
          name: "Standard",
          summary: "",
          bullets:
            kind === "experience" || kind === "projects"
              ? [{ id: createResumeUid("blt"), text: "" }]
              : [],
          tags: [],
          updatedAt: now,
        },
      ],
    };

    onUpdateBank((prev) => ({
      ...prev,
      items: [newItem, ...prev.items],
    }));
    setSelectedItemId(newItem.id);
    setSelectedVariantByItem((prev) => ({ ...prev, [newItem.id]: varId }));
    setMobilePane("edit");
    onToast?.(`Added "${newItem.title}" to Bank`, "success");
  };

  const handleQuickAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    const targetKind = filter.type === "kind" ? filter.kind : quickKind;
    const targetCustomId =
      filter.type === "kind" && filter.kind === "custom"
        ? filter.customSectionId
        : undefined;
    createNewPiece(quickTitle, targetKind, targetCustomId);
    setQuickTitle("");
  };

  const handleCreateHeader = () => {
    const now = new Date().toISOString();
    const hdr: ResumeHeaderVariant = {
      id: createResumeUid("hdr"),
      name: `Profile ${bank.headers.length + 1}`,
      fullName: bank.headers[0]?.fullName || "Your Name",
      headline: "",
      email: bank.headers[0]?.email || "",
      phone: bank.headers[0]?.phone || "",
      location: bank.headers[0]?.location || "",
      website: bank.headers[0]?.website || "",
      links: structuredCloneSafe(bank.headers[0]?.links ?? []),
      updatedAt: now,
    };
    onUpdateBank((prev) => ({
      ...prev,
      headers: [...prev.headers, hdr],
      defaultHeaderId: prev.defaultHeaderId || hdr.id,
    }));
    setSelectedHeaderId(hdr.id);
    setFilter({ type: "headers" });
    setMobilePane("edit");
  };

  const updateItem = (
    itemId: string,
    updater: (item: ResumeBankItem) => ResumeBankItem,
  ) => {
    const now = new Date().toISOString();
    onUpdateBank((prev) => ({
      ...prev,
      items: prev.items.map((it) =>
        it.id === itemId ? { ...updater(it), updatedAt: now } : it,
      ),
    }));
  };

  const updateActiveVariant = (
    updater: (v: ResumeBankItemVariant) => ResumeBankItemVariant,
  ) => {
    if (!selectedItem || !activeVariant) return;
    const now = new Date().toISOString();
    updateItem(selectedItem.id, (it) => ({
      ...it,
      variants: it.variants.map((v) =>
        v.id === activeVariant.id ? { ...updater(v), updatedAt: now } : v,
      ),
    }));
  };

  const handleAddVariant = () => {
    if (!selectedItem || !activeVariant) return;
    const now = new Date().toISOString();
    const newVarId = createResumeUid("var");
    const cloned: ResumeBankItemVariant = {
      ...structuredCloneSafe(activeVariant),
      id: newVarId,
      name: `Variant ${selectedItem.variants.length + 1}`,
      bullets: activeVariant.bullets.map((b) => ({
        ...b,
        id: createResumeUid("blt"),
      })),
      updatedAt: now,
    };
    updateItem(selectedItem.id, (it) => ({
      ...it,
      variants: [...it.variants, cloned],
    }));
    setSelectedVariantByItem((prev) => ({
      ...prev,
      [selectedItem.id]: newVarId,
    }));
    onToast?.("Created new variant tab", "success");
  };

  const handleDeleteVariant = (variantId: string) => {
    if (!selectedItem || selectedItem.variants.length <= 1) return;
    const remaining = selectedItem.variants.filter((v) => v.id !== variantId);
    const nextDefault =
      selectedItem.defaultVariantId === variantId
        ? remaining[0].id
        : selectedItem.defaultVariantId;
    updateItem(selectedItem.id, (it) => ({
      ...it,
      defaultVariantId: nextDefault,
      variants: remaining,
    }));
    setSelectedVariantByItem((prev) => ({
      ...prev,
      [selectedItem.id]: remaining[0].id,
    }));
  };

  const handleDuplicatePiece = (item: ResumeBankItem) => {
    const now = new Date().toISOString();
    const cloned: ResumeBankItem = {
      ...structuredCloneSafe(item),
      id: createResumeUid("bit"),
      title: `${item.title} (Copy)`,
      createdAt: now,
      updatedAt: now,
    };
    onUpdateBank((prev) => ({
      ...prev,
      items: [cloned, ...prev.items],
    }));
    setSelectedItemId(cloned.id);
    onToast?.(`Duplicated "${item.title}"`, "success");
  };

  const handleDeletePiece = (itemId: string) => {
    onUpdateBank((prev) => ({
      ...prev,
      items: prev.items.filter((i) => i.id !== itemId),
    }));
    if (selectedItemId === itemId) {
      const remaining = bank.items.filter((i) => i.id !== itemId);
      setSelectedItemId(remaining[0]?.id ?? null);
    }
    setConfirmDeleteId(null);
    onToast?.("Removed piece from Career Bank", "neutral");
  };

  const handleParseRawPaste = () => {
    const text = pasteRawText.trim();
    if (!text) return;

    // Try structured resume parser first; if single block of bullets, parse directly into current category
    const parsed = parsePlainTextToResumeDraft(text, "Pasted Pieces");
    if (parsed.items.length > 0) {
      onUpdateBank((prev) => ({
        ...prev,
        items: [...parsed.items, ...prev.items],
      }));
      setSelectedItemId(parsed.items[0].id);
      setPasteModalOpen(false);
      setPasteRawText("");
      setMobilePane("edit");
      onToast?.(
        `Parsed ${parsed.items.length} piece(s) into Career Bank`,
        "success",
      );
      return;
    }

    // Fallback: create single piece from raw lines
    const lines = text
      .split(/\r?\n/)
      .map((l) => l.replace(/^[•\-*▪◦–]\s+/, "").trim())
      .filter(Boolean);
    const now = new Date().toISOString();
    const varId = createResumeUid("var");
    const kind = filter.type === "kind" ? filter.kind : quickKind;
    const newItem: ResumeBankItem = {
      id: createResumeUid("bit"),
      kind,
      title: lines[0]?.slice(0, 64) || "Pasted Piece",
      subtitle: "",
      location: "",
      dateText: "",
      defaultVariantId: varId,
      createdAt: now,
      updatedAt: now,
      variants: [
        {
          id: varId,
          name: "Standard",
          summary: lines.length === 1 ? lines[0] : "",
          bullets:
            lines.length > 1
              ? lines.slice(1).map((t) => ({ id: createResumeUid("blt"), text: t }))
              : [],
          tags: [],
          updatedAt: now,
        },
      ],
    };
    onUpdateBank((prev) => ({
      ...prev,
      items: [newItem, ...prev.items],
    }));
    setSelectedItemId(newItem.id);
    setPasteModalOpen(false);
    setPasteRawText("");
    setMobilePane("edit");
    onToast?.("Created piece from pasted text", "success");
  };

  const handleAddCustomSection = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newCustomLabel.trim();
    if (!label) return;
    const id = createResumeUid("csec");
    onUpdateBank((prev) => ({
      ...prev,
      customSections: [
        ...prev.customSections,
        { id, label, layoutHint: "list", createdAt: new Date().toISOString() },
      ],
    }));
    setNewCustomLabel("");
    setAddingCustomSec(false);
    setFilter({ type: "kind", kind: "custom", customSectionId: id });
  };

  const kindCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of bank.items) {
      const key =
        item.kind === "custom"
          ? `custom:${item.customSectionId ?? ""}`
          : item.kind;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [bank.items]);

  const isHeadersMode = filter.type === "headers";

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      {/* Mobile List | Edit Switcher */}
      <div
        className="lg:hidden px-3 py-2 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        <div
          className="grid grid-cols-2 p-0.5 rounded-lg border flex-1 max-w-xs"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setMobilePane("list")}
            className="h-7 rounded-md text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor:
                mobilePane === "list"
                  ? "var(--bg-surface-subtle)"
                  : "transparent",
              color:
                mobilePane === "list"
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
            }}
          >
            Pieces ({isHeadersMode ? bank.headers.length : filteredItems.length})
          </button>
          <button
            type="button"
            onClick={() => setMobilePane("edit")}
            className="h-7 rounded-md text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor:
                mobilePane === "edit"
                  ? "var(--bg-surface-subtle)"
                  : "transparent",
              color:
                mobilePane === "edit"
                  ? "var(--text-primary)"
                  : "var(--text-muted)",
            }}
          >
            Editor
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPasteModalOpen(true)}
          className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
            color: "var(--text-secondary)",
          }}
        >
          <ClipboardPaste className="w-3.5 h-3.5" />
          <span>Paste</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 flex overflow-hidden">
        {/* 1. LEFT RAIL: Section Categories + Tags Only (Desktop) */}
        <aside
          className="hidden md:flex w-52 lg:w-56 shrink-0 border-r flex-col overflow-y-auto p-3 space-y-4"
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                setFilter({ type: "all" });
                setActiveTag(null);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  filter.type === "all" && !activeTag
                    ? "var(--accent-soft)"
                    : "transparent",
                color:
                  filter.type === "all" && !activeTag
                    ? "var(--accent)"
                    : "var(--text-primary)",
              }}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Layers className="w-3.5 h-3.5 shrink-0" />
                <span>All Pieces</span>
              </span>
              <span className="font-mono-tabular text-[11px] opacity-75">
                {bank.items.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setFilter({ type: "headers" });
                setActiveTag(null);
              }}
              className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  filter.type === "headers"
                    ? "var(--accent-soft)"
                    : "transparent",
                color:
                  filter.type === "headers"
                    ? "var(--accent)"
                    : "var(--text-primary)",
              }}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <UserCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Headers &amp; Profiles</span>
              </span>
              <span className="font-mono-tabular text-[11px] opacity-75">
                {bank.headers.length}
              </span>
            </button>
          </div>

          <div className="space-y-0.5">
            <div
              className="px-2.5 pb-1 text-[11px] font-semibold"
              style={{ color: "var(--text-muted)" }}
            >
              Sections
            </div>
            {STANDARD_KINDS.map((kind) => {
              const active =
                filter.type === "kind" && filter.kind === kind;
              const count = kindCounts.get(kind) ?? 0;
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={() => {
                    setFilter({ type: "kind", kind });
                    setActiveTag(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <span className="truncate">
                    {BANK_KIND_META[kind].pluralLabel}
                  </span>
                  <span className="font-mono-tabular text-[11px] opacity-75">
                    {count}
                  </span>
                </button>
              );
            })}

            {bank.customSections.map((csec) => {
              const active =
                filter.type === "kind" &&
                filter.kind === "custom" &&
                filter.customSectionId === csec.id;
              const count = kindCounts.get(`custom:${csec.id}`) ?? 0;
              return (
                <button
                  key={csec.id}
                  type="button"
                  onClick={() => {
                    setFilter({
                      type: "kind",
                      kind: "custom",
                      customSectionId: csec.id,
                    });
                    setActiveTag(null);
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active
                      ? "var(--accent-soft)"
                      : "transparent",
                    color: active ? "var(--accent)" : "var(--text-secondary)",
                  }}
                >
                  <span className="truncate">{csec.label}</span>
                  <span className="font-mono-tabular text-[11px] opacity-75">
                    {count}
                  </span>
                </button>
              );
            })}

            {addingCustomSec ? (
              <form onSubmit={handleAddCustomSection} className="pt-1 flex gap-1">
                <input
                  type="text"
                  value={newCustomLabel}
                  onChange={(e) => setNewCustomLabel(e.target.value)}
                  placeholder="Section name…"
                  autoFocus
                  className="flex-1 min-w-0 h-7 px-2 rounded-md border text-xs outline-none"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
                <button
                  type="submit"
                  className="h-7 px-2 rounded-md text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Add
                </button>
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setAddingCustomSec(true)}
                className="w-full px-2.5 py-1.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                style={{ color: "var(--text-muted)" }}
              >
                <Plus className="w-3 h-3" />
                <span>Custom section</span>
              </button>
            )}
          </div>

          {/* Tags Filter */}
          {allTags.length > 0 && (
            <div className="space-y-1.5">
              <div className="px-2.5 flex items-center justify-between">
                <span
                  className="text-[11px] font-semibold"
                  style={{ color: "var(--text-muted)" }}
                >
                  Tags
                </span>
                {activeTag && (
                  <button
                    type="button"
                    onClick={() => setActiveTag(null)}
                    className="text-[11px] cursor-pointer hover:underline"
                    style={{ color: "var(--accent)" }}
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1 px-1">
                {allTags.slice(0, 18).map(([tag, count]) => {
                  const active = activeTag === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        if (filter.type === "headers") {
                          setFilter({ type: "all" });
                        }
                        setActiveTag(active ? null : tag);
                      }}
                      className="px-2 py-0.5 rounded-md border text-[11px] inline-flex items-center gap-1 cursor-pointer transition-colors"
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
                      <span>{tag}</span>
                      <span className="font-mono-tabular opacity-65">
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </aside>

        {/* 2. MASTER LIST: Quick-Add Bar + Search + Piece/Header List */}
        <section
          className={`${
            mobilePane === "list" ? "flex" : "hidden lg:flex"
          } w-full lg:w-[360px] xl:w-[400px] shrink-0 border-r flex-col overflow-hidden`}
          style={{
            backgroundColor: "var(--bg-canvas)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Mobile Category Strip */}
          <div
            className="md:hidden px-3 py-2 border-b flex items-center gap-1.5 overflow-x-auto shrink-0"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <button
              type="button"
              onClick={() => setFilter({ type: "all" })}
              className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor:
                  filter.type === "all"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                color:
                  filter.type === "all"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              All ({bank.items.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter({ type: "headers" })}
              className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer"
              style={{
                backgroundColor:
                  filter.type === "headers"
                    ? "var(--accent-soft)"
                    : "var(--bg-surface)",
                color:
                  filter.type === "headers"
                    ? "var(--accent)"
                    : "var(--text-secondary)",
              }}
            >
              Headers ({bank.headers.length})
            </button>
            {STANDARD_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilter({ type: "kind", kind: k })}
                className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap cursor-pointer"
                style={{
                  backgroundColor:
                    filter.type === "kind" && filter.kind === k
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                  color:
                    filter.type === "kind" && filter.kind === k
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                }}
              >
                {BANK_KIND_META[k].label}
              </button>
            ))}
          </div>

          {!isHeadersMode ? (
            <>
              {/* Quick-add bar at top of list + Paste / Import */}
              <div
                className="p-3 border-b space-y-2 shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <form
                  onSubmit={handleQuickAddSubmit}
                  className="flex items-center gap-1.5"
                >
                  <select
                    value={
                      filter.type === "kind" && filter.kind !== "custom"
                        ? filter.kind
                        : quickKind
                    }
                    onChange={(e) => {
                      const nextK = e.target.value as Exclude<
                        ResumeBankItemKind,
                        "custom"
                      >;
                      setQuickKind(nextK);
                    }}
                    disabled={filter.type === "kind"}
                    className="h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer disabled:opacity-75"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                    aria-label="New piece category"
                  >
                    {STANDARD_KINDS.map((k) => (
                      <option key={k} value={k}>
                        {BANK_KIND_META[k].label}
                      </option>
                    ))}
                  </select>
                  <input
                    ref={quickInputRef}
                    type="text"
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder="Quick-add piece title…"
                    className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!quickTitle.trim()}
                    className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>

                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search
                      className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      style={{ color: "var(--text-muted)" }}
                    />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search pieces, bullets, tags…"
                      className="w-full h-7.5 pl-8 pr-7 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setPasteModalOpen(true)}
                    className="h-7.5 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                    title="Paste raw text to parse into pieces"
                  >
                    <ClipboardPaste className="w-3 h-3" />
                    <span>Paste text</span>
                  </button>

                  {onOpenImport && (
                    <button
                      type="button"
                      onClick={onOpenImport}
                      className="h-7.5 px-2 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                      title="Import JSON or Markdown"
                    >
                      <Upload className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Piece List */}
              <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {filteredItems.length === 0 ? (
                  <div className="p-8 text-center">
                    <p
                      className="text-xs font-medium"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      No career pieces match
                    </p>
                    <p
                      className="text-[11px] mt-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Use the quick-add bar above or paste raw text to create pieces.
                    </p>
                  </div>
                ) : (
                  filteredItems.map((item) => {
                    const selected = selectedItem?.id === item.id;
                    const usedCount = getResumesUsingBankItem(
                      item.id,
                      resumes,
                    ).length;
                    const kindLabel =
                      item.kind === "custom"
                        ? bank.customSections.find(
                            (c) => c.id === item.customSectionId,
                          )?.label || "Custom"
                        : BANK_KIND_META[item.kind].label;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setSelectedItemId(item.id);
                          setMobilePane("edit");
                        }}
                        className="w-full px-3.5 py-2.5 text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5"
                        style={{
                          backgroundColor: selected
                            ? "var(--accent-soft)"
                            : "transparent",
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-[13px] font-semibold truncate">
                            {item.title}
                          </div>
                          {(item.subtitle || item.dateText) && (
                            <div
                              className="text-[11px] truncate mt-0.5"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              {[item.subtitle, item.dateText]
                                .filter(Boolean)
                                .join(" · ")}
                            </div>
                          )}
                          <div
                            className="text-[11px] mt-1 flex items-center gap-1.5"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <span>{kindLabel}</span>
                            {item.variants.length > 1 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-tabular">
                                  {item.variants.length} variants
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        <span
                          className="shrink-0 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono-tabular border"
                          style={{
                            borderColor:
                              usedCount > 0
                                ? "var(--border-strong)"
                                : "var(--border-subtle)",
                            backgroundColor:
                              usedCount > 0
                                ? "var(--bg-surface)"
                                : "transparent",
                            color:
                              usedCount > 0
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                          }}
                          title={`Used in ${usedCount} resume(s)`}
                        >
                          {usedCount > 0 ? `${usedCount} used` : "Unused"}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            /* Headers List */
            <>
              <div
                className="p-3 border-b flex items-center justify-between gap-2 shrink-0"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <span className="text-xs font-semibold">
                  Header &amp; Contact Profiles
                </span>
                <button
                  type="button"
                  onClick={handleCreateHeader}
                  className="h-7.5 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Profile</span>
                </button>
              </div>
              <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {bank.headers.map((hdr) => {
                  const selected = selectedHeader?.id === hdr.id;
                  const isDefault = bank.defaultHeaderId === hdr.id;
                  const count = getHeaderVariantUsageCount(
                    hdr.id,
                    resumes,
                    bank.defaultHeaderId,
                  );
                  return (
                    <button
                      key={hdr.id}
                      type="button"
                      onClick={() => {
                        setSelectedHeaderId(hdr.id);
                        setMobilePane("edit");
                      }}
                      className="w-full px-3.5 py-3 text-left cursor-pointer flex items-start justify-between gap-2"
                      style={{
                        backgroundColor: selected
                          ? "var(--accent-soft)"
                          : "transparent",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[13px] font-semibold truncate">
                            {hdr.name}
                          </span>
                          {isDefault && (
                            <Star
                              className="w-3 h-3 shrink-0"
                              style={{ color: "var(--accent)" }}
                              fill="currentColor"
                            />
                          )}
                        </div>
                        <div
                          className="text-[11px] truncate mt-0.5"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {hdr.fullName}
                          {hdr.headline ? ` · ${hdr.headline}` : ""}
                        </div>
                      </div>
                      <span
                        className="text-[10px] font-mono-tabular px-1.5 py-0.5 rounded border shrink-0"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        {count} used
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </section>

        {/* 3. RIGHT INLINE EDITOR */}
        <main
          className={`${
            mobilePane === "edit" ? "flex" : "hidden lg:flex"
          } flex-1 min-w-0 flex-col overflow-hidden`}
          style={{ backgroundColor: "var(--bg-surface)" }}
        >
          {isHeadersMode ? (
            selectedHeader ? (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 max-w-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="flex items-center gap-2 min-w-0">
                    <UserCheck
                      className="w-4 h-4 shrink-0"
                      style={{ color: "var(--accent)" }}
                    />
                    <input
                      type="text"
                      value={selectedHeader.name}
                      onChange={(e) => {
                        const val = e.target.value;
                        onUpdateBank((prev) => ({
                          ...prev,
                          headers: prev.headers.map((h) =>
                            h.id === selectedHeader.id
                              ? { ...h, name: val, updatedAt: new Date().toISOString() }
                              : h,
                          ),
                        }));
                      }}
                      className="text-base font-semibold bg-transparent outline-none border-b border-transparent focus:border-[var(--accent)]"
                    />
                  </div>
                  <div className="flex items-center gap-1.5">
                    {bank.defaultHeaderId !== selectedHeader.id && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBank((prev) => ({
                            ...prev,
                            defaultHeaderId: selectedHeader.id,
                          }))
                        }
                        className="h-7.5 px-2.5 rounded-lg border text-xs font-medium cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        Set as default
                      </button>
                    )}
                    {bank.headers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateBank((prev) => {
                            const next = prev.headers.filter(
                              (h) => h.id !== selectedHeader.id,
                            );
                            return {
                              ...prev,
                              headers: next,
                              defaultHeaderId:
                                prev.defaultHeaderId === selectedHeader.id
                                  ? next[0]?.id ?? ""
                                  : prev.defaultHeaderId,
                            };
                          });
                        }}
                        className="h-7.5 w-7.5 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                        style={{ color: "var(--danger)" }}
                        title="Delete profile"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {(
                    [
                      { key: "fullName", label: "Full Name" },
                      { key: "headline", label: "Headline / Role" },
                      { key: "email", label: "Email" },
                      { key: "phone", label: "Phone" },
                      { key: "location", label: "Location" },
                      { key: "website", label: "Website" },
                    ] as const
                  ).map((f) => (
                    <label key={f.key} className="space-y-1">
                      <span
                        className="text-[11px] font-medium block"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {f.label}
                      </span>
                      <input
                        type="text"
                        value={selectedHeader[f.key] ?? ""}
                        onChange={(e) => {
                          const val = e.target.value;
                          onUpdateBank((prev) => ({
                            ...prev,
                            headers: prev.headers.map((h) =>
                              h.id === selectedHeader.id
                                ? {
                                    ...h,
                                    [f.key]: val,
                                    updatedAt: new Date().toISOString(),
                                  }
                                : h,
                            ),
                          }));
                        }}
                        className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </label>
                  ))}
                </div>

                <div className="space-y-2 pt-2">
                  <div className="flex items-center justify-between">
                    <span
                      className="text-xs font-semibold"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      Links ({selectedHeader.links.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateBank((prev) => ({
                          ...prev,
                          headers: prev.headers.map((h) =>
                            h.id === selectedHeader.id
                              ? {
                                  ...h,
                                  links: [
                                    ...h.links,
                                    {
                                      id: createResumeUid("hl"),
                                      label: "GitHub",
                                      url: "https://",
                                    },
                                  ],
                                }
                              : h,
                          ),
                        }));
                      }}
                      className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <Plus className="w-3 h-3" /> Add link
                    </button>
                  </div>
                  <div className="space-y-1.5">
                    {selectedHeader.links.map((lnk) => (
                      <div key={lnk.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={lnk.label}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateBank((prev) => ({
                              ...prev,
                              headers: prev.headers.map((h) =>
                                h.id === selectedHeader.id
                                  ? {
                                      ...h,
                                      links: h.links.map((l) =>
                                        l.id === lnk.id
                                          ? { ...l, label: val }
                                          : l,
                                      ),
                                    }
                                  : h,
                              ),
                            }));
                          }}
                          placeholder="Label"
                          className="w-28 h-8 px-2 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <input
                          type="text"
                          value={lnk.url}
                          onChange={(e) => {
                            const val = e.target.value;
                            onUpdateBank((prev) => ({
                              ...prev,
                              headers: prev.headers.map((h) =>
                                h.id === selectedHeader.id
                                  ? {
                                      ...h,
                                      links: h.links.map((l) =>
                                        l.id === lnk.id ? { ...l, url: val } : l,
                                      ),
                                    }
                                  : h,
                              ),
                            }));
                          }}
                          placeholder="https://..."
                          className="flex-1 h-8 px-2 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBank((prev) => ({
                              ...prev,
                              headers: prev.headers.map((h) =>
                                h.id === selectedHeader.id
                                  ? {
                                      ...h,
                                      links: h.links.filter(
                                        (l) => l.id !== lnk.id,
                                      ),
                                    }
                                  : h,
                              ),
                            }))
                          }
                          className="h-8 w-8 rounded-lg flex items-center justify-center cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div
                className="flex-1 flex items-center justify-center p-8 text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Create or select a header profile to edit.
              </div>
            )
          ) : selectedItem && activeVariant ? (
            <div className="flex-1 overflow-y-auto">
              {/* Top Piece Header Bar */}
              <div
                className="px-4 sm:px-6 py-3 border-b flex flex-wrap items-center justify-between gap-2 sticky top-0 z-10"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="text-xs font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {selectedItem.kind === "custom"
                      ? bank.customSections.find(
                          (c) => c.id === selectedItem.customSectionId,
                        )?.label || "Custom"
                      : BANK_KIND_META[selectedItem.kind].label}
                  </span>

                  {/* Clickable Usage Badge + Resume List Popover */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setUsagePopoverOpen((v) => !v)}
                      className="h-6.5 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg-surface-subtle)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color:
                          activeItemResumes.length > 0
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                    >
                      <Link2 className="w-3 h-3" />
                      <span className="font-mono-tabular">
                        Used in {activeItemResumes.length}{" "}
                        {activeItemResumes.length === 1 ? "resume" : "resumes"}
                      </span>
                    </button>

                    {usagePopoverOpen && (
                      <div
                        className="absolute left-0 top-full mt-1.5 z-30 w-72 rounded-xl border p-2.5 shadow-lg space-y-1.5"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-subtle)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <div className="flex items-center justify-between px-1">
                          <span
                            className="text-[11px] font-semibold"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Linked Resumes
                          </span>
                          <button
                            type="button"
                            onClick={() => setUsagePopoverOpen(false)}
                            className="cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {activeItemResumes.length === 0 ? (
                          <p
                            className="text-xs px-1 py-2"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Not linked to any resume yet.
                          </p>
                        ) : (
                          <div className="max-h-56 overflow-y-auto space-y-1">
                            {activeItemResumes.map((res) => {
                              const st = RESUME_STATUS_MAP[res.status];
                              return (
                                <button
                                  key={res.id}
                                  type="button"
                                  onClick={() => onOpenResume(res.id)}
                                  className="w-full px-2 py-1.5 rounded-lg text-left flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                >
                                  <div className="min-w-0">
                                    <div className="text-xs font-medium truncate">
                                      {res.title}
                                    </div>
                                    <div
                                      className="text-[10px]"
                                      style={{ color: st.color }}
                                    >
                                      {st.label}
                                    </div>
                                  </div>
                                  <ExternalLink
                                    className="w-3.5 h-3.5 shrink-0"
                                    style={{ color: "var(--text-muted)" }}
                                  />
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleDuplicatePiece(selectedItem)}
                    className="h-7.5 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <Copy className="w-3 h-3" />
                    <span>Duplicate</span>
                  </button>

                  {confirmDeleteId === selectedItem.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleDeletePiece(selectedItem.id)}
                        className="h-7.5 px-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                        style={{ backgroundColor: "var(--danger)" }}
                      >
                        {activeItemResumes.length > 0
                          ? `Delete (used in ${activeItemResumes.length})`
                          : "Confirm Delete"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="h-7.5 px-2 rounded-lg text-xs cursor-pointer"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedItem.id)}
                      className="h-7.5 w-7.5 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                      style={{ color: "var(--danger)" }}
                      title="Delete piece"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Piece Core Fields + Variant Tabs */}
              <div className="p-4 sm:p-6 max-w-3xl space-y-5">
                {/* Title & Core Metadata */}
                <div className="space-y-3">
                  <input
                    type="text"
                    value={selectedItem.title}
                    onChange={(e) =>
                      updateItem(selectedItem.id, (it) => ({
                        ...it,
                        title: e.target.value,
                      }))
                    }
                    placeholder="Role, Project, Skill Group, or Degree Title"
                    className="w-full text-lg font-semibold bg-transparent outline-none border-b border-transparent focus:border-[var(--accent)] pb-1"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    <label className="space-y-1">
                      <span
                        className="text-[11px] font-medium block"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Subtitle / Org
                      </span>
                      <input
                        type="text"
                        value={selectedItem.subtitle}
                        onChange={(e) =>
                          updateItem(selectedItem.id, (it) => ({
                            ...it,
                            subtitle: e.target.value,
                          }))
                        }
                        placeholder="Company or School"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span
                        className="text-[11px] font-medium block"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Date Range
                      </span>
                      <input
                        type="text"
                        value={selectedItem.dateText}
                        onChange={(e) =>
                          updateItem(selectedItem.id, (it) => ({
                            ...it,
                            dateText: e.target.value,
                          }))
                        }
                        placeholder="2022 — Present"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span
                        className="text-[11px] font-medium block"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Location
                      </span>
                      <input
                        type="text"
                        value={selectedItem.location}
                        onChange={(e) =>
                          updateItem(selectedItem.id, (it) => ({
                            ...it,
                            location: e.target.value,
                          }))
                        }
                        placeholder="Remote / City"
                        className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </label>
                    <label className="space-y-1">
                      <span
                        className="text-[11px] font-medium block"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Category
                      </span>
                      <select
                        value={selectedItem.kind}
                        onChange={(e) =>
                          updateItem(selectedItem.id, (it) => ({
                            ...it,
                            kind: e.target.value as ResumeBankItemKind,
                          }))
                        }
                        className="w-full h-8 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        {STANDARD_KINDS.map((k) => (
                          <option key={k} value={k}>
                            {BANK_KIND_META[k].label}
                          </option>
                        ))}
                        {selectedItem.kind === "custom" && (
                          <option value="custom">Custom Section</option>
                        )}
                      </select>
                    </label>
                  </div>
                </div>

                {/* Variant Tabs inside the Piece Editor */}
                <div
                  className="rounded-xl border overflow-hidden"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div
                    className="px-3 pt-2.5 border-b flex flex-wrap items-center justify-between gap-2"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center gap-1 overflow-x-auto">
                      {selectedItem.variants.map((v) => {
                        const active = v.id === activeVariant.id;
                        const isDef = selectedItem.defaultVariantId === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() =>
                              setSelectedVariantByItem((prev) => ({
                                ...prev,
                                [selectedItem.id]: v.id,
                              }))
                            }
                            className="px-3 py-1.5 rounded-t-lg text-xs font-medium inline-flex items-center gap-1.5 border-t border-x cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: active
                                ? "var(--bg-canvas)"
                                : "transparent",
                              borderColor: active
                                ? "var(--border-subtle)"
                                : "transparent",
                              color: active
                                ? "var(--text-primary)"
                                : "var(--text-muted)",
                              marginBottom: active ? "-1px" : "0",
                            }}
                          >
                            <span>{v.name}</span>
                            {isDef && (
                              <Star
                                className="w-3 h-3"
                                style={{ color: "var(--accent)" }}
                                fill="currentColor"
                              />
                            )}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        onClick={handleAddVariant}
                        className="px-2 py-1.5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:underline whitespace-nowrap"
                        style={{ color: "var(--accent)" }}
                      >
                        <Plus className="w-3 h-3" />
                        <span>New variant</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5 pb-1.5">
                      {renamingVariantId === activeVariant.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const name = variantNameDraft.trim();
                            if (name) {
                              updateActiveVariant((v) => ({ ...v, name }));
                            }
                            setRenamingVariantId(null);
                          }}
                          className="flex items-center gap-1"
                        >
                          <input
                            type="text"
                            value={variantNameDraft}
                            onChange={(e) => setVariantNameDraft(e.target.value)}
                            autoFocus
                            className="h-6.5 w-28 px-2 rounded border text-[11px] outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                          <button
                            type="submit"
                            className="h-6.5 px-2 rounded text-[11px] font-semibold cursor-pointer"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            Save
                          </button>
                        </form>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingVariantId(activeVariant.id);
                              setVariantNameDraft(activeVariant.name);
                            }}
                            className="text-[11px] px-2 py-1 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            Rename
                          </button>
                          {selectedItem.defaultVariantId !==
                            activeVariant.id && (
                            <button
                              type="button"
                              onClick={() =>
                                updateItem(selectedItem.id, (it) => ({
                                  ...it,
                                  defaultVariantId: activeVariant.id,
                                }))
                              }
                              className="text-[11px] px-2 py-1 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              Set default
                            </button>
                          )}
                          {selectedItem.variants.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                handleDeleteVariant(activeVariant.id)
                              }
                              className="text-[11px] px-2 py-1 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                              style={{ color: "var(--danger)" }}
                            >
                              Remove
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>

                  {/* Variant Body */}
                  <div className="p-4 space-y-4">
                    {/* Summary / Prose */}
                    <div className="space-y-1">
                      <label
                        className="text-[11px] font-medium block"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {selectedItem.kind === "summary"
                          ? "Summary Paragraph"
                          : "Short Description (Optional)"}
                      </label>
                      <textarea
                        rows={selectedItem.kind === "summary" ? 4 : 2}
                        value={activeVariant.summary}
                        onChange={(e) =>
                          updateActiveVariant((v) => ({
                            ...v,
                            summary: e.target.value,
                          }))
                        }
                        placeholder="Concise context or positioning statement…"
                        className="w-full p-2.5 rounded-lg border text-xs leading-relaxed outline-none focus:border-[var(--accent)] resize-y"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </div>

                    {/* Bullets */}
                    {selectedItem.kind !== "summary" && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <span
                            className="text-[11px] font-medium"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Bullets ({activeVariant.bullets.length})
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              updateActiveVariant((v) => ({
                                ...v,
                                bullets: [
                                  ...v.bullets,
                                  { id: createResumeUid("blt"), text: "" },
                                ],
                              }))
                            }
                            className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-subtle)]"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <Plus className="w-3 h-3" /> Add bullet
                          </button>
                        </div>

                        <div className="space-y-1.5">
                          {activeVariant.bullets.map((b, idx) => (
                            <div
                              key={b.id}
                              className="flex items-start gap-1.5 group"
                            >
                              <span
                                className="mt-2 text-xs select-none"
                                style={{ color: "var(--text-muted)" }}
                              >
                                •
                              </span>
                              <textarea
                                rows={2}
                                value={b.text}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  updateActiveVariant((v) => ({
                                    ...v,
                                    bullets: v.bullets.map((row) =>
                                      row.id === b.id
                                        ? { ...row, text: val }
                                        : row,
                                    ),
                                  }));
                                }}
                                placeholder="Quantified impact, action verb, measurable outcome…"
                                className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs leading-relaxed outline-none focus:border-[var(--accent)] resize-y"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              />
                              <div className="flex flex-col gap-0.5 pt-1">
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() =>
                                    updateActiveVariant((v) => ({
                                      ...v,
                                      bullets: reorderArr(
                                        v.bullets,
                                        idx,
                                        idx - 1,
                                      ),
                                    }))
                                  }
                                  className="p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] disabled:opacity-25 cursor-pointer"
                                  title="Move up"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  disabled={
                                    idx === activeVariant.bullets.length - 1
                                  }
                                  onClick={() =>
                                    updateActiveVariant((v) => ({
                                      ...v,
                                      bullets: reorderArr(
                                        v.bullets,
                                        idx,
                                        idx + 1,
                                      ),
                                    }))
                                  }
                                  className="p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] disabled:opacity-25 cursor-pointer"
                                  title="Move down"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateActiveVariant((v) => ({
                                      ...v,
                                      bullets: v.bullets.filter(
                                        (row) => row.id !== b.id,
                                      ),
                                    }))
                                  }
                                  className="p-0.5 rounded hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                                  style={{ color: "var(--danger)" }}
                                  title="Remove bullet"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Tags / Skills */}
                    <div className="space-y-1.5">
                      <label
                        className="text-[11px] font-medium block"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {selectedItem.kind === "skills"
                          ? "Skills (rendered in resume)"
                          : "Tags (for filtering in Bank)"}
                      </label>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeVariant.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-2 py-0.5 rounded-md border text-xs inline-flex items-center gap-1"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <Tag
                              className="w-2.5 h-2.5"
                              style={{ color: "var(--text-muted)" }}
                            />
                            <span>{tag}</span>
                            <button
                              type="button"
                              onClick={() =>
                                updateActiveVariant((v) => ({
                                  ...v,
                                  tags: v.tags.filter((t) => t !== tag),
                                }))
                              }
                              className="cursor-pointer opacity-60 hover:opacity-100"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const added = newTagInput
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean);
                            if (added.length === 0) return;
                            updateActiveVariant((v) => ({
                              ...v,
                              tags: Array.from(new Set([...v.tags, ...added])),
                            }));
                            setNewTagInput("");
                          }}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            type="text"
                            value={newTagInput}
                            onChange={(e) => setNewTagInput(e.target.value)}
                            placeholder="+ Add tag (comma-separated)…"
                            className="h-7 w-44 px-2 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                        </form>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div
              className="flex-1 flex flex-col items-center justify-center p-8 text-center"
              style={{ color: "var(--text-muted)" }}
            >
              <Layers className="w-7 h-7 mb-2 opacity-50" />
              <p className="text-xs font-medium">
                Select a career piece on the left, or add a new one above.
              </p>
            </div>
          )}
        </main>
      </div>

      {/* Paste Raw Text to Parse Modal */}
      {pasteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: "rgba(15, 23, 42, 0.45)" }}
          onClick={() => setPasteModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border shadow-xl overflow-hidden flex flex-col"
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
              <div className="flex items-center gap-2">
                <ClipboardPaste
                  className="w-4 h-4"
                  style={{ color: "var(--accent)" }}
                />
                <h3 className="text-sm font-semibold">
                  Paste Raw Text to Parse into Bank
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="p-1 rounded-lg cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 space-y-3">
              <p
                className="text-xs leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                Paste full resume sections (Experience, Skills, Education) or a
                single role with bullets. Kanso will automatically extract
                structured Career Bank pieces.
              </p>
              <textarea
                rows={9}
                value={pasteRawText}
                onChange={(e) => setPasteRawText(e.target.value)}
                placeholder={`EXPERIENCE\nSenior Engineer | Acme Corp | 2022 - Present\n• Built distributed sync engine reducing latency by 40%\n• Mentored 5 engineers across frontend architecture`}
                autoFocus
                className="w-full p-3 rounded-xl border text-xs font-mono leading-relaxed outline-none focus:border-[var(--accent)] resize-y"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  borderColor: "var(--border-subtle)",
                }}
              />
            </div>

            <div
              className="px-4 py-3 border-t flex items-center justify-end gap-2"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!pasteRawText.trim()}
                onClick={handleParseRawPaste}
                className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>Parse &amp; Add to Bank</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
