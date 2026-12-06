import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  Folder,
  FolderOpen,
  FolderPlus,
  GripVertical,
  Layers,
  Link2,
  Menu,
  Plus,
  Search,
  Star,
  Tag,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import type {
  ResumeBankFolder,
  ResumeBankItem,
  ResumeBankItemKind,
  ResumeBankItemVariant,
  ResumeCareerBank,
  ResumeHeaderVariant,
  ResumeRecord,
} from "../../types/resume";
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
  createTrigger?: number;
}

type DirectoryNode =
  | { type: "all" }
  | { type: "headers" }
  | {
      type: "category";
      kind: ResumeBankItemKind;
      customSectionId?: string;
      folderId?: string | null;
    };

const STANDARD_KINDS: Array<Exclude<ResumeBankItemKind, "custom">> = [
  "summary",
  "experience",
  "projects",
  "education",
  "skills",
  "certifications",
  "awards",
  "links",
];

function reorderArr<T>(arr: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= arr.length || to >= arr.length) {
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
  createTrigger = 0,
}) => {
  const [node, setNode] = useState<DirectoryNode>({ type: "all" });
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(
    () => bank.items[0]?.id ?? null,
  );
  const [selectedHeaderId, setSelectedHeaderId] = useState<string | null>(
    () => bank.defaultHeaderId || bank.headers[0]?.id || null,
  );
  const [selectedVariantByItem, setSelectedVariantByItem] = useState<
    Record<string, string>
  >({});

  // Mobile navigation: directory drawer & detail pane toggle
  const [mobileTreeOpen, setMobileTreeOpen] = useState(false);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  // Tree expansion & inline creation states
  const [expandedCats, setExpandedCats] = useState<Set<string>>(
    () => new Set(["experience", "projects", "skills"]),
  );
  const [creatingFolderKey, setCreatingFolderKey] = useState<string | null>(null);
  const [newFolderName, setNewFolderName] = useState("");
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renameFolderDraft, setRenameFolderDraft] = useState("");
  const [addingCustomSec, setAddingCustomSec] = useState(false);
  const [newCustomLabel, setNewCustomLabel] = useState("");
  const [confirmDeletePieceId, setConfirmDeletePieceId] = useState<string | null>(null);

  const [dragBulletIdx, setDragBulletIdx] = useState<number | null>(null);
  const [dragPieceId, setDragPieceId] = useState<string | null>(null);

  useBackHandler(mobileTreeOpen, BACK_PRIORITY.SHEET, () => {
    setMobileTreeOpen(false);
  });

  useBackHandler(mobileDetailOpen, BACK_PRIORITY.SUBSCREEN, () => {
    setMobileDetailOpen(false);
  });

  useBackHandler(Boolean(confirmDeletePieceId), BACK_PRIORITY.CONFIRM, () => {
    setConfirmDeletePieceId(null);
  });

  const folders = bank.folders ?? [];

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of bank.items) {
      const seenInItem = new Set<string>();
      for (const v of item.variants) {
        for (const t of v.tags) {
          const clean = t.trim();
          if (clean && !seenInItem.has(clean)) {
            seenInItem.add(clean);
            counts.set(clean, (counts.get(clean) ?? 0) + 1);
          }
        }
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 24);
  }, [bank.items]);

  const getDescendantFolderIds = (rootFolderId: string): Set<string> => {
    const set = new Set<string>([rootFolderId]);
    let added = true;
    while (added) {
      added = false;
      for (const f of folders) {
        if (f.parentId && set.has(f.parentId) && !set.has(f.id)) {
          set.add(f.id);
          added = true;
        }
      }
    }
    return set;
  };

  const visibleItems = useMemo(() => {
    if (node.type === "headers") return [];
    const q = search.trim().toLowerCase();
    const folderIds =
      node.type === "category" && node.folderId
        ? getDescendantFolderIds(node.folderId)
        : null;

    return bank.items.filter((item) => {
      if (node.type === "category") {
        if (item.kind !== node.kind) return false;
        if (
          node.kind === "custom" &&
          node.customSectionId &&
          item.customSectionId !== node.customSectionId
        ) {
          return false;
        }
        if (folderIds && (!item.folderId || !folderIds.has(item.folderId))) {
          return false;
        }
      }

      if (activeTag) {
        const hasTag = item.variants.some((v) =>
          v.tags.some((t) => t.trim() === activeTag),
        );
        if (!hasTag) return false;
      }

      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.location.toLowerCase().includes(q) ||
        item.variants.some(
          (v) =>
            v.name.toLowerCase().includes(q) ||
            v.summary.toLowerCase().includes(q) ||
            v.bullets.some((b) => b.text.toLowerCase().includes(q)) ||
            v.tags.some((t) => t.toLowerCase().includes(q)),
        )
      );
    });
  }, [bank.items, node, search, activeTag, folders]);

  // Keep selection synced to visible list on desktop when switching categories
  useEffect(() => {
    if (node.type === "headers") {
      if (
        !selectedHeaderId ||
        !bank.headers.some((h) => h.id === selectedHeaderId)
      ) {
        setSelectedHeaderId(bank.defaultHeaderId || bank.headers[0]?.id || null);
      }
      return;
    }
    if (
      visibleItems.length > 0 &&
      (!selectedItemId || !visibleItems.some((i) => i.id === selectedItemId))
    ) {
      setSelectedItemId(visibleItems[0].id);
    } else if (visibleItems.length === 0) {
      setSelectedItemId(null);
    }
  }, [node, visibleItems, bank.headers, bank.defaultHeaderId]);

  const handleAddHeader = () => {
    const now = new Date().toISOString();
    const newHeader: ResumeHeaderVariant = {
      id: createResumeUid("hdr"),
      name: `Profile ${bank.headers.length + 1}`,
      fullName: bank.headers[0]?.fullName || "Your Name",
      headline: "",
      email: bank.headers[0]?.email || "",
      phone: bank.headers[0]?.phone || "",
      location: bank.headers[0]?.location || "",
      website: bank.headers[0]?.website || "",
      links: [],
      updatedAt: now,
    };
    onUpdateBank((prev) => ({
      ...prev,
      headers: [...prev.headers, newHeader],
      defaultHeaderId: prev.defaultHeaderId || newHeader.id,
    }));
    setSelectedHeaderId(newHeader.id);
    setMobileDetailOpen(true);
  };

  const handleAddItem = (forcedKind?: ResumeBankItemKind) => {
    const now = new Date().toISOString();
    const kind: ResumeBankItemKind =
      forcedKind ??
      (node.type === "category" ? node.kind : "experience");
    const customSectionId =
      node.type === "category" && node.kind === "custom"
        ? node.customSectionId
        : undefined;
    const folderId =
      node.type === "category" && node.folderId ? node.folderId : undefined;
    const varId = createResumeUid("var");

    const newItem: ResumeBankItem = {
      id: createResumeUid("bit"),
      kind,
      ...(customSectionId ? { customSectionId } : {}),
      ...(folderId ? { folderId } : {}),
      title:
        kind === "summary"
          ? "Tailored Summary"
          : kind === "skills"
            ? "Skill Group"
            : `New ${BANK_KIND_META[kind].label}`,
      subtitle: "",
      location: "",
      dateText: "",
      variants: [
        {
          id: varId,
          name: "Standard",
          summary: "",
          bullets:
            kind === "experience" || kind === "projects"
              ? [{ id: createResumeUid("blt"), text: "" }]
              : [],
          tags: activeTag ? [activeTag] : [],
          updatedAt: now,
        },
      ],
      defaultVariantId: varId,
      createdAt: now,
      updatedAt: now,
    };

    onUpdateBank((prev) => ({
      ...prev,
      items: [newItem, ...prev.items],
    }));
    setSelectedItemId(newItem.id);
    setSelectedVariantByItem((prev) => ({ ...prev, [newItem.id]: varId }));
    setMobileDetailOpen(true);
  };

  // Triggered from top ResumesHeader "+ New Piece"
  useEffect(() => {
    if (createTrigger === 0) return;
    if (node.type === "headers") {
      handleAddHeader();
    } else {
      handleAddItem();
    }
  }, [createTrigger]);

  const handleCreateCustomSection = () => {
    const trimmed = newCustomLabel.trim();
    if (!trimmed) return;
    const id = createResumeUid("csec");
    onUpdateBank((prev) => ({
      ...prev,
      customSections: [
        ...prev.customSections,
        {
          id,
          label: trimmed,
          layoutHint: "list",
          createdAt: new Date().toISOString(),
        },
      ],
    }));
    setNewCustomLabel("");
    setAddingCustomSec(false);
    setNode({ type: "category", kind: "custom", customSectionId: id, folderId: null });
    setExpandedCats((prev) => new Set(prev).add(`custom:${id}`));
  };

  const handleCreateFolder = (
    kind: ResumeBankItemKind,
    customSectionId?: string,
    parentId: string | null = null,
  ) => {
    const trimmed = newFolderName.trim();
    if (!trimmed) {
      setCreatingFolderKey(null);
      return;
    }
    const newFolder: ResumeBankFolder = {
      id: createResumeUid("rbf"),
      kind,
      ...(customSectionId ? { customSectionId } : {}),
      parentId,
      name: trimmed,
      sortOrder: folders.length,
      createdAt: new Date().toISOString(),
    };
    onUpdateBank((prev) => ({
      ...prev,
      folders: [...(prev.folders ?? []), newFolder],
    }));
    setNewFolderName("");
    setCreatingFolderKey(null);
    const catKey = customSectionId ? `custom:${customSectionId}` : kind;
    setExpandedCats((prev) => new Set(prev).add(catKey));
    setNode({
      type: "category",
      kind,
      ...(customSectionId ? { customSectionId } : {}),
      folderId: newFolder.id,
    });
  };

  const handleRenameFolder = (folderId: string) => {
    const trimmed = renameFolderDraft.trim();
    if (!trimmed) {
      setRenamingFolderId(null);
      return;
    }
    onUpdateBank((prev) => ({
      ...prev,
      folders: (prev.folders ?? []).map((f) =>
        f.id === folderId ? { ...f, name: trimmed } : f,
      ),
    }));
    setRenamingFolderId(null);
  };

  const handleDeleteFolder = (folderId: string) => {
    const target = folders.find((f) => f.id === folderId);
    onUpdateBank((prev) => ({
      ...prev,
      folders: (prev.folders ?? [])
        .filter((f) => f.id !== folderId)
        .map((f) =>
          f.parentId === folderId
            ? { ...f, parentId: target?.parentId ?? null }
            : f,
        ),
      items: prev.items.map((it) =>
        it.folderId === folderId
          ? { ...it, folderId: target?.parentId ?? undefined }
          : it,
      ),
    }));
    if (node.type === "category" && node.folderId === folderId) {
      setNode({
        type: "category",
        kind: node.kind,
        customSectionId: node.customSectionId,
        folderId: target?.parentId ?? null,
      });
    }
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

  const updateVariant = (
    itemId: string,
    variantId: string,
    updater: (v: ResumeBankItemVariant) => ResumeBankItemVariant,
  ) => {
    const now = new Date().toISOString();
    updateItem(itemId, (it) => ({
      ...it,
      variants: it.variants.map((v) =>
        v.id === variantId ? { ...updater(v), updatedAt: now } : v,
      ),
    }));
  };

  const selectedItem =
    node.type !== "headers"
      ? visibleItems.find((i) => i.id === selectedItemId) ??
        bank.items.find((i) => i.id === selectedItemId) ??
        null
      : null;

  const selectedHeader =
    node.type === "headers"
      ? bank.headers.find((h) => h.id === selectedHeaderId) ?? null
      : null;

  const breadcrumbLabel = useMemo(() => {
    if (node.type === "all") return "Resume Bank / All Pieces";
    if (node.type === "headers") return "Resume Bank / Headers & Contact";
    const catLabel =
      node.kind === "custom"
        ? bank.customSections.find((c) => c.id === node.customSectionId)
            ?.label || "Custom"
        : BANK_KIND_META[node.kind].pluralLabel;
    if (!node.folderId) return `Resume Bank / ${catLabel}`;
    const folderName =
      folders.find((f) => f.id === node.folderId)?.name || "Folder";
    return `Resume Bank / ${catLabel} / ${folderName}`;
  }, [node, bank.customSections, folders]);

  const renderFolderTree = (
    kind: ResumeBankItemKind,
    customSectionId: string | undefined,
    parentId: string | null,
    depth = 0,
  ) => {
    const childFolders = folders.filter(
      (f) =>
        f.kind === kind &&
        (f.customSectionId ?? undefined) === customSectionId &&
        (f.parentId ?? null) === parentId,
    );
    if (childFolders.length === 0) return null;

    return childFolders.map((folder) => {
      const isSelected =
        node.type === "category" &&
        node.kind === kind &&
        node.customSectionId === customSectionId &&
        node.folderId === folder.id;
      const folderCount = bank.items.filter(
        (it) => it.folderId === folder.id,
      ).length;
      const isRenaming = renamingFolderId === folder.id;

      return (
        <div key={folder.id}>
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              if (dragPieceId) {
                updateItem(dragPieceId, (it) => ({
                  ...it,
                  folderId: folder.id,
                }));
                setDragPieceId(null);
              }
            }}
            className="group flex items-center gap-1 rounded-lg pr-1"
            style={{
              paddingLeft: `${12 + depth * 12}px`,
              backgroundColor: isSelected
                ? "var(--accent-soft)"
                : "transparent",
            }}
          >
            {isRenaming ? (
              <input
                type="text"
                value={renameFolderDraft}
                onChange={(e) => setRenameFolderDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleRenameFolder(folder.id);
                  if (e.key === "Escape") setRenamingFolderId(null);
                }}
                onBlur={() => handleRenameFolder(folder.id)}
                autoFocus
                className="flex-1 h-6.5 px-1.5 my-0.5 rounded border text-xs outline-none"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--accent)",
                }}
              />
            ) : (
              <button
                type="button"
                onClick={() => {
                  setNode({
                    type: "category",
                    kind,
                    ...(customSectionId ? { customSectionId } : {}),
                    folderId: folder.id,
                  });
                  setMobileTreeOpen(false);
                }}
                className="flex-1 min-w-0 h-7 flex items-center gap-1.5 text-left text-xs cursor-pointer"
                style={{
                  color: isSelected
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                  fontWeight: isSelected ? 600 : 400,
                }}
              >
                {isSelected ? (
                  <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Folder className="w-3.5 h-3.5 shrink-0 opacity-75" />
                )}
                <span className="truncate flex-1">{folder.name}</span>
                {folderCount > 0 && (
                  <span className="text-[10px] font-mono-tabular opacity-70">
                    {folderCount}
                  </span>
                )}
              </button>
            )}

            <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setRenamingFolderId(folder.id);
                  setRenameFolderDraft(folder.name);
                }}
                className="p-0.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                title="Rename folder"
              >
                <Edit3 className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => handleDeleteFolder(folder.id)}
                className="p-0.5 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                style={{ color: "var(--danger)" }}
                title="Delete folder (keeps pieces)"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          </div>
          {renderFolderTree(kind, customSectionId, folder.id, depth + 1)}
        </div>
      );
    });
  };

  const renderDirectorySidebar = () => (
    <div className="flex flex-col h-full overflow-y-auto p-2.5 space-y-3">
      {/* Overview Nodes */}
      <div className="space-y-0.5">
        <button
          type="button"
          onClick={() => {
            setNode({ type: "all" });
            setMobileTreeOpen(false);
          }}
          className="w-full h-8 px-2.5 rounded-lg flex items-center justify-between text-xs font-medium cursor-pointer"
          style={{
            backgroundColor:
              node.type === "all" ? "var(--accent-soft)" : "transparent",
            color:
              node.type === "all" ? "var(--accent)" : "var(--text-primary)",
          }}
        >
          <span className="flex items-center gap-2 truncate">
            <Layers className="w-3.5 h-3.5 shrink-0" />
            <span>All Pieces</span>
          </span>
          <span className="text-[11px] font-mono-tabular opacity-75">
            {bank.items.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setNode({ type: "headers" });
            setMobileTreeOpen(false);
          }}
          className="w-full h-8 px-2.5 rounded-lg flex items-center justify-between text-xs font-medium cursor-pointer"
          style={{
            backgroundColor:
              node.type === "headers" ? "var(--accent-soft)" : "transparent",
            color:
              node.type === "headers"
                ? "var(--accent)"
                : "var(--text-primary)",
          }}
        >
          <span className="flex items-center gap-2 truncate">
            <UserCheck className="w-3.5 h-3.5 shrink-0" />
            <span>Headers &amp; Contact</span>
          </span>
          <span className="text-[11px] font-mono-tabular opacity-75">
            {bank.headers.length}
          </span>
        </button>
      </div>

      {/* Category Directories + Custom Folders */}
      <div className="space-y-0.5">
        <div
          className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider"
          style={{ color: "var(--text-muted)" }}
        >
          Categories &amp; Folders
        </div>

        {STANDARD_KINDS.map((kind) => {
          const catKey = kind;
          const isExpanded = expandedCats.has(catKey);
          const count = bank.items.filter((i) => i.kind === kind).length;
          const catFolders = folders.filter(
            (f) => f.kind === kind && !f.customSectionId,
          );
          const isSelected =
            node.type === "category" &&
            node.kind === kind &&
            !node.folderId;
          const isCreatingFolder = creatingFolderKey === catKey;

          return (
            <div key={kind} className="space-y-0.5">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragPieceId) {
                    updateItem(dragPieceId, (it) => ({
                      ...it,
                      kind,
                      customSectionId: undefined,
                      folderId: undefined,
                    }));
                    setDragPieceId(null);
                  }
                }}
                className="group flex items-center gap-0.5 rounded-lg pr-1"
                style={{
                  backgroundColor: isSelected
                    ? "var(--accent-soft)"
                    : "transparent",
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedCats((prev) => {
                      const next = new Set(prev);
                      if (next.has(catKey)) next.delete(catKey);
                      else next.add(catKey);
                      return next;
                    })
                  }
                  className="h-7 w-5 flex items-center justify-center shrink-0 cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  aria-label={`Toggle ${BANK_KIND_META[kind].pluralLabel} folders`}
                >
                  {catFolders.length > 0 ? (
                    isExpanded ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )
                  ) : (
                    <span className="w-1 h-1 rounded-full bg-current opacity-40" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setNode({ type: "category", kind, folderId: null });
                    setMobileTreeOpen(false);
                  }}
                  className="flex-1 min-w-0 h-7 flex items-center justify-between text-left text-xs font-medium cursor-pointer"
                  style={{
                    color: isSelected
                      ? "var(--accent)"
                      : "var(--text-primary)",
                  }}
                >
                  <span className="truncate">
                    {BANK_KIND_META[kind].pluralLabel}
                  </span>
                  <span className="text-[10.5px] font-mono-tabular opacity-70 ml-1">
                    {count}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolderKey(catKey);
                    setNewFolderName("");
                  }}
                  className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded hover:bg-[var(--bg-surface)] cursor-pointer shrink-0"
                  style={{ color: "var(--text-muted)" }}
                  title={`New folder in ${BANK_KIND_META[kind].pluralLabel}`}
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
              </div>

              {isCreatingFolder && (
                <div className="pl-5 pr-1 py-0.5 flex items-center gap-1">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateFolder(kind);
                      if (e.key === "Escape") setCreatingFolderKey(null);
                    }}
                    placeholder="Folder name…"
                    autoFocus
                    className="flex-1 min-w-0 h-6.5 px-2 rounded border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--accent)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleCreateFolder(kind)}
                    className="h-6.5 px-2 rounded text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Add
                  </button>
                </div>
              )}

              {isExpanded && renderFolderTree(kind, undefined, null)}
            </div>
          );
        })}

        {/* Custom Sections */}
        {bank.customSections.map((csec) => {
          const catKey = `custom:${csec.id}`;
          const isExpanded = expandedCats.has(catKey);
          const count = bank.items.filter(
            (i) => i.kind === "custom" && i.customSectionId === csec.id,
          ).length;
          const isSelected =
            node.type === "category" &&
            node.kind === "custom" &&
            node.customSectionId === csec.id &&
            !node.folderId;

          return (
            <div key={csec.id} className="space-y-0.5">
              <div
                className="group flex items-center gap-0.5 rounded-lg pr-1"
                style={{
                  backgroundColor: isSelected
                    ? "var(--accent-soft)"
                    : "transparent",
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    setExpandedCats((prev) => {
                      const next = new Set(prev);
                      if (next.has(catKey)) next.delete(catKey);
                      else next.add(catKey);
                      return next;
                    })
                  }
                  className="h-7 w-5 flex items-center justify-center shrink-0 cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3 h-3" />
                  ) : (
                    <ChevronRight className="w-3 h-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNode({
                      type: "category",
                      kind: "custom",
                      customSectionId: csec.id,
                      folderId: null,
                    });
                    setMobileTreeOpen(false);
                  }}
                  className="flex-1 min-w-0 h-7 flex items-center justify-between text-left text-xs font-medium cursor-pointer"
                  style={{
                    color: isSelected
                      ? "var(--accent)"
                      : "var(--text-primary)",
                  }}
                >
                  <span className="truncate">{csec.label}</span>
                  <span className="text-[10.5px] font-mono-tabular opacity-70 ml-1">
                    {count}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingFolderKey(catKey);
                    setNewFolderName("");
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[var(--bg-surface)] cursor-pointer"
                  style={{ color: "var(--text-muted)" }}
                  title="New folder"
                >
                  <FolderPlus className="w-3 h-3" />
                </button>
              </div>
              {creatingFolderKey === catKey && (
                <div className="pl-5 pr-1 py-0.5 flex items-center gap-1">
                  <input
                    type="text"
                    value={newFolderName}
                    onChange={(e) => setNewFolderName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCreateFolder("custom", csec.id);
                      if (e.key === "Escape") setCreatingFolderKey(null);
                    }}
                    placeholder="Folder name…"
                    autoFocus
                    className="flex-1 min-w-0 h-6.5 px-2 rounded border text-xs outline-none"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--accent)",
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => handleCreateFolder("custom", csec.id)}
                    className="h-6.5 px-2 rounded text-[11px] font-semibold cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    Add
                  </button>
                </div>
              )}
              {isExpanded && renderFolderTree("custom", csec.id, null)}
            </div>
          );
        })}

        {addingCustomSec ? (
          <div className="px-1 pt-1 flex items-center gap-1">
            <input
              type="text"
              value={newCustomLabel}
              onChange={(e) => setNewCustomLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateCustomSection();
                if (e.key === "Escape") setAddingCustomSec(false);
              }}
              placeholder="Section name…"
              autoFocus
              className="flex-1 min-w-0 h-7 px-2 rounded-lg border text-xs outline-none"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--accent)",
              }}
            />
            <button
              type="button"
              onClick={handleCreateCustomSection}
              className="h-7 px-2 rounded-lg text-[11px] font-semibold cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Add
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAddingCustomSec(true)}
            className="w-full h-7 px-2.5 mt-1 rounded-lg border border-dashed text-[11px] font-medium flex items-center gap-1.5 cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <Plus className="w-3 h-3" />
            <span>Custom Section</span>
          </button>
        )}
      </div>

      {/* Tags Filter */}
      {allTags.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="px-2 flex items-center justify-between">
            <span
              className="text-[10px] font-semibold uppercase tracking-wider flex items-center gap-1"
              style={{ color: "var(--text-muted)" }}
            >
              <Tag className="w-3 h-3" />
              <span>Tags</span>
            </span>
            {activeTag && (
              <button
                type="button"
                onClick={() => setActiveTag(null)}
                className="text-[10px] font-medium cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                Clear
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-1 px-1">
            {allTags.map(([tag, count]) => {
              const selected = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={() => {
                    setActiveTag(selected ? null : tag);
                    if (node.type === "headers") setNode({ type: "all" });
                    setMobileTreeOpen(false);
                  }}
                  className="px-1.5 py-0.5 rounded border text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    backgroundColor: selected
                      ? "var(--accent-soft)"
                      : "var(--bg-surface)",
                    borderColor: selected
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    color: selected
                      ? "var(--accent)"
                      : "var(--text-secondary)",
                  }}
                >
                  <span>{tag}</span>
                  <span className="font-mono-tabular opacity-65 text-[9.5px]">
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden relative">
      {/* Desktop Left Directory Tree */}
      <aside
        className="hidden md:flex w-60 lg:w-64 shrink-0 border-r flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-surface-subtle)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {renderDirectorySidebar()}
      </aside>

      {/* Mobile Directory Drawer */}
      {mobileTreeOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex bg-black/45"
          onClick={() => setMobileTreeOpen(false)}
        >
          <div
            className="w-72 max-w-[84vw] h-full border-r flex flex-col overflow-hidden"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-3 py-2.5 border-b flex items-center justify-between"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span className="text-xs font-bold uppercase tracking-wider">
                Resume Bank Directory
              </span>
              <button
                type="button"
                onClick={() => setMobileTreeOpen(false)}
                className="p-1 rounded-lg"
                aria-label="Close directory"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderDirectorySidebar()}
          </div>
        </div>
      )}

      {/* Middle Items Workspace */}
      <section
        className={`${
          mobileDetailOpen ? "hidden lg:flex" : "flex"
        } w-full lg:w-[330px] xl:w-[360px] shrink-0 border-r flex-col min-h-0 overflow-hidden`}
        style={{
          backgroundColor: "var(--bg-canvas)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Breadcrumb + Search + Add */}
        <div
          className="p-3 border-b space-y-2 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileTreeOpen(true)}
                className="md:hidden h-7.5 w-7.5 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
                aria-label="Open directory tree"
              >
                <Menu className="w-3.5 h-3.5" />
              </button>
              <span
                className="text-[11px] font-medium truncate"
                style={{ color: "var(--text-muted)" }}
                title={breadcrumbLabel}
              >
                {breadcrumbLabel}
              </span>
            </div>

            {node.type === "category" && node.kind !== "custom" && (
              <button
                type="button"
                onClick={() => {
                  setCreatingFolderKey(node.kind);
                  setNewFolderName("");
                  setMobileTreeOpen(true);
                }}
                className="hidden md:inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer shrink-0"
                style={{ color: "var(--text-muted)" }}
                title="New subfolder in this category"
              >
                <FolderPlus className="w-3 h-3" />
                <span>Folder</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {node.type !== "headers" && (
              <div className="relative flex-1 min-w-0">
                <Search
                  className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter pieces…"
                  className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              </div>
            )}

            <button
              type="button"
              onClick={node.type === "headers" ? handleAddHeader : () => handleAddItem()}
              className="h-8 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{node.type === "headers" ? "Add Header" : "Add Piece"}</span>
            </button>
          </div>

          {activeTag && (
            <div className="flex items-center justify-between text-[11px]">
              <span style={{ color: "var(--accent)" }}>
                Tag filter: <strong>{activeTag}</strong>
              </span>
              <button
                type="button"
                onClick={() => setActiveTag(null)}
                className="underline cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {/* List Rows */}
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {node.type === "headers" ? (
            bank.headers.length === 0 ? (
              <div
                className="p-6 text-center text-xs space-y-2"
                style={{ color: "var(--text-muted)" }}
              >
                <p>No header profiles yet.</p>
                <button
                  type="button"
                  onClick={handleAddHeader}
                  className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Create Header Profile
                </button>
              </div>
            ) : (
              bank.headers.map((hdr) => {
                const selected = hdr.id === selectedHeaderId;
                const isDefault = bank.defaultHeaderId === hdr.id;
                const usage = getHeaderVariantUsageCount(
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
                      setMobileDetailOpen(true);
                    }}
                    className="w-full p-2.5 rounded-xl border text-left space-y-1 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: selected
                        ? "var(--bg-surface)"
                        : "var(--bg-surface-subtle)",
                      borderColor: selected
                        ? "var(--accent)"
                        : "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold truncate">
                        {hdr.name}
                      </span>
                      {isDefault && (
                        <span
                          className="text-[10px] font-medium px-1.5 py-0.5 rounded"
                          style={{
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          Default
                        </span>
                      )}
                    </div>
                    <div
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {hdr.fullName || "Unnamed"}
                      {hdr.headline ? ` · ${hdr.headline}` : ""}
                    </div>
                    <div
                      className="text-[10px] font-mono-tabular"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Used in {usage} {usage === 1 ? "resume" : "resumes"}
                    </div>
                  </button>
                );
              })
            )
          ) : visibleItems.length === 0 ? (
            <div
              className="p-6 text-center text-xs space-y-2.5"
              style={{ color: "var(--text-muted)" }}
            >
              <p>No pieces match this folder or filter.</p>
              <button
                type="button"
                onClick={() => handleAddItem()}
                className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                + Add Piece Here
              </button>
            </div>
          ) : (
            visibleItems.map((item) => {
              const selected = item.id === selectedItemId;
              const usageList = getResumesUsingBankItem(item.id, resumes);
              const folderName = item.folderId
                ? folders.find((f) => f.id === item.folderId)?.name
                : null;
              const kindLabel =
                item.kind === "custom"
                  ? bank.customSections.find(
                      (c) => c.id === item.customSectionId,
                    )?.label || "Custom"
                  : BANK_KIND_META[item.kind].label;

              return (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDragPieceId(item.id)}
                  onDragEnd={() => setDragPieceId(null)}
                  onClick={() => {
                    setSelectedItemId(item.id);
                    setMobileDetailOpen(true);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      setSelectedItemId(item.id);
                      setMobileDetailOpen(true);
                    }
                  }}
                  className="p-2.5 rounded-xl border text-left space-y-1 cursor-pointer transition-colors"
                  style={{
                    backgroundColor: selected
                      ? "var(--bg-surface)"
                      : "var(--bg-surface-subtle)",
                    borderColor: selected
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-semibold line-clamp-1">
                      {item.title}
                    </span>
                    <span
                      className="text-[10px] font-mono-tabular shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {item.variants.length}v
                    </span>
                  </div>
                  {(item.subtitle || item.dateText) && (
                    <div
                      className="text-[11px] truncate"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {[item.subtitle, item.dateText].filter(Boolean).join(" · ")}
                    </div>
                  )}
                  <div
                    className="flex items-center justify-between gap-2 text-[10px] font-mono-tabular"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <span className="truncate">
                      {kindLabel}
                      {folderName ? ` / ${folderName}` : ""}
                    </span>
                    <span className="shrink-0">
                      {usageList.length > 0
                        ? `Used in ${usageList.length}`
                        : "Unused"}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Right Master-Detail Inspector */}
      <main
        className={`${
          mobileDetailOpen ? "flex" : "hidden lg:flex"
        } flex-1 min-w-0 min-h-0 flex-col overflow-hidden`}
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        {/* Mobile Back to List bar */}
        <div
          className="lg:hidden px-3 py-2 border-b flex items-center justify-between shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <button
            type="button"
            onClick={() => setMobileDetailOpen(false)}
            className="h-7.5 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-secondary)",
            }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Pieces</span>
          </button>
          <span
            className="text-[11px] truncate ml-2"
            style={{ color: "var(--text-muted)" }}
          >
            {node.type === "headers"
              ? selectedHeader?.name
              : selectedItem?.title}
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {node.type === "headers" ? (
            !selectedHeader ? (
              <div
                className="max-w-md mx-auto mt-12 text-center text-xs"
                style={{ color: "var(--text-muted)" }}
              >
                Select or create a Header profile from the list to inspect and
                edit its fields.
              </div>
            ) : (
              <div className="max-w-2xl mx-auto space-y-5">
                <div
                  className="p-4 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <input
                      type="text"
                      value={selectedHeader.name}
                      onChange={(e) =>
                        onUpdateBank((prev) => ({
                          ...prev,
                          headers: prev.headers.map((h) =>
                            h.id === selectedHeader.id
                              ? {
                                  ...h,
                                  name: e.target.value,
                                  updatedAt: new Date().toISOString(),
                                }
                              : h,
                          ),
                        }))
                      }
                      className="h-8 px-2.5 rounded-lg border text-xs font-semibold outline-none focus:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBank((prev) => ({
                            ...prev,
                            defaultHeaderId: selectedHeader.id,
                          }))
                        }
                        className="h-7.5 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor:
                            bank.defaultHeaderId === selectedHeader.id
                              ? "var(--accent-soft)"
                              : "var(--bg-surface-subtle)",
                          borderColor:
                            bank.defaultHeaderId === selectedHeader.id
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                          color:
                            bank.defaultHeaderId === selectedHeader.id
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        <Star className="w-3 h-3" />
                        <span>
                          {bank.defaultHeaderId === selectedHeader.id
                            ? "Default"
                            : "Set Default"}
                        </span>
                      </button>

                      {bank.headers.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateBank((prev) => {
                              const remaining = prev.headers.filter(
                                (h) => h.id !== selectedHeader.id,
                              );
                              return {
                                ...prev,
                                headers: remaining,
                                defaultHeaderId:
                                  prev.defaultHeaderId === selectedHeader.id
                                    ? (remaining[0]?.id ?? "")
                                    : prev.defaultHeaderId,
                              };
                            })
                          }
                          className="h-7.5 w-7.5 rounded-lg border flex items-center justify-center cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--danger)",
                          }}
                          aria-label="Delete header profile"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(
                      [
                        ["fullName", "Full Name"],
                        ["headline", "Professional Headline"],
                        ["email", "Email"],
                        ["phone", "Phone"],
                        ["location", "Location"],
                        ["website", "Website"],
                      ] as const
                    ).map(([field, label]) => (
                      <label key={field} className="space-y-1">
                        <span
                          className="text-[11px] font-medium block"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {label}
                        </span>
                        <input
                          type="text"
                          value={selectedHeader[field] ?? ""}
                          onChange={(e) =>
                            onUpdateBank((prev) => ({
                              ...prev,
                              headers: prev.headers.map((h) =>
                                h.id === selectedHeader.id
                                  ? {
                                      ...h,
                                      [field]: e.target.value,
                                      updatedAt: new Date().toISOString(),
                                    }
                                  : h,
                              ),
                            }))
                          }
                          className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                      </label>
                    ))}
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between">
                      <span
                        className="text-[11px] font-medium"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Header Links ({selectedHeader.links.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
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
                                    updatedAt: new Date().toISOString(),
                                  }
                                : h,
                            ),
                          }))
                        }
                        className="text-[11px] font-medium cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        + Add Link
                      </button>
                    </div>
                    {selectedHeader.links.map((lnk) => (
                      <div key={lnk.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={lnk.label}
                          onChange={(e) =>
                            onUpdateBank((prev) => ({
                              ...prev,
                              headers: prev.headers.map((h) =>
                                h.id === selectedHeader.id
                                  ? {
                                      ...h,
                                      links: h.links.map((l) =>
                                        l.id === lnk.id
                                          ? { ...l, label: e.target.value }
                                          : l,
                                      ),
                                    }
                                  : h,
                              ),
                            }))
                          }
                          placeholder="Label"
                          className="w-28 h-7.5 px-2 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <input
                          type="text"
                          value={lnk.url}
                          onChange={(e) =>
                            onUpdateBank((prev) => ({
                              ...prev,
                              headers: prev.headers.map((h) =>
                                h.id === selectedHeader.id
                                  ? {
                                      ...h,
                                      links: h.links.map((l) =>
                                        l.id === lnk.id
                                          ? { ...l, url: e.target.value }
                                          : l,
                                      ),
                                    }
                                  : h,
                              ),
                            }))
                          }
                          placeholder="https://…"
                          className="flex-1 h-7.5 px-2 rounded-lg border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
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
                          className="h-7.5 w-7.5 rounded-lg flex items-center justify-center cursor-pointer"
                          style={{ color: "var(--danger)" }}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Linked Resumes Using This Header */}
                {(() => {
                  const usingHeaders = resumes.filter((r) => {
                    const hs = r.sections.find((s) => s.kind === "header");
                    return (
                      (hs?.headerVariantId || bank.defaultHeaderId) ===
                      selectedHeader.id
                    );
                  });
                  return (
                    <div
                      className="p-4 rounded-xl border space-y-2"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between text-xs font-semibold">
                        <span className="flex items-center gap-1.5">
                          <Link2
                            className="w-3.5 h-3.5"
                            style={{ color: "var(--accent)" }}
                          />
                          <span>Reused in {usingHeaders.length} resumes</span>
                        </span>
                      </div>
                      {usingHeaders.length === 0 ? (
                        <p
                          className="text-xs"
                          style={{ color: "var(--text-muted)" }}
                        >
                          No resumes currently reference this header profile.
                        </p>
                      ) : (
                        <div className="space-y-1">
                          {usingHeaders.map((r) => (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => onOpenResume(r.id)}
                              className="w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-left text-xs hover:bg-[var(--bg-surface-subtle)] cursor-pointer"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              <span className="font-medium truncate">
                                {r.title}
                              </span>
                              <ExternalLink
                                className="w-3.5 h-3.5 shrink-0"
                                style={{ color: "var(--text-muted)" }}
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
            )
          ) : !selectedItem ? (
            <div
              className="max-w-md mx-auto mt-12 text-center text-xs space-y-2"
              style={{ color: "var(--text-muted)" }}
            >
              <p>Select a piece from the list or create a new one.</p>
              <button
                type="button"
                onClick={() => handleAddItem()}
                className="h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                + New Piece
              </button>
            </div>
          ) : (
            (() => {
              const activeVarId =
                selectedVariantByItem[selectedItem.id] &&
                selectedItem.variants.some(
                  (v) => v.id === selectedVariantByItem[selectedItem.id],
                )
                  ? selectedVariantByItem[selectedItem.id]
                  : selectedItem.defaultVariantId ||
                    selectedItem.variants[0]?.id;
              const activeVar =
                selectedItem.variants.find((v) => v.id === activeVarId) ??
                selectedItem.variants[0];
              const linkedResumes = getResumesUsingBankItem(
                selectedItem.id,
                resumes,
              );
              const compatibleFolders = folders.filter(
                (f) =>
                  f.kind === selectedItem.kind &&
                  (f.customSectionId ?? undefined) ===
                    selectedItem.customSectionId,
              );
              const isConfirmDelete = confirmDeletePieceId === selectedItem.id;

              return (
                <div className="max-w-3xl mx-auto space-y-4">
                  {/* Shared Piece Metadata */}
                  <div
                    className="p-4 rounded-xl border space-y-3"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {selectedItem.kind === "custom"
                          ? bank.customSections.find(
                              (c) => c.id === selectedItem.customSectionId,
                            )?.label || "Custom Piece"
                          : BANK_KIND_META[selectedItem.kind].label}
                        {" · "}
                        Live-linked across Resume Bank
                      </span>

                      <div className="flex items-center gap-2">
                        {compatibleFolders.length > 0 && (
                          <select
                            value={selectedItem.folderId ?? ""}
                            onChange={(e) =>
                              updateItem(selectedItem.id, (it) => ({
                                ...it,
                                folderId: e.target.value || undefined,
                              }))
                            }
                            aria-label="Assign folder"
                            className="h-7.5 px-2 rounded-lg border text-xs outline-none cursor-pointer"
                            style={{
                              backgroundColor: "var(--bg-surface-subtle)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            <option value="">Root / Unfiled</option>
                            {compatibleFolders.map((f) => (
                              <option key={f.id} value={f.id}>
                                Folder: {f.name}
                              </option>
                            ))}
                          </select>
                        )}

                        {isConfirmDelete ? (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateBank((prev) => ({
                                ...prev,
                                items: prev.items.filter(
                                  (i) => i.id !== selectedItem.id,
                                ),
                              }));
                              setConfirmDeletePieceId(null);
                              setMobileDetailOpen(false);
                            }}
                            className="h-7.5 px-2.5 rounded-lg text-xs font-semibold text-white cursor-pointer"
                            style={{ backgroundColor: "var(--danger)" }}
                          >
                            Confirm Delete
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeletePieceId(selectedItem.id)
                            }
                            className="h-7.5 px-2 rounded-lg border text-xs inline-flex items-center gap-1 cursor-pointer"
                            style={{
                              borderColor: "var(--border-subtle)",
                              color: "var(--danger)",
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Delete</span>
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="space-y-1">
                        <span
                          className="text-[11px] font-medium block"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Title / Role / Group
                        </span>
                        <input
                          type="text"
                          value={selectedItem.title}
                          onChange={(e) =>
                            updateItem(selectedItem.id, (it) => ({
                              ...it,
                              title: e.target.value,
                            }))
                          }
                          className="w-full h-8.5 px-2.5 rounded-lg border text-xs font-semibold outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                      </label>
                      <label className="space-y-1">
                        <span
                          className="text-[11px] font-medium block"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Company / School / Org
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
                          className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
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
                          className="w-full h-8.5 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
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
                          placeholder="e.g. 2022 — Present"
                          className="w-full h-8.5 px-2.5 rounded-lg border text-xs font-mono-tabular outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface-subtle)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                      </label>
                    </div>
                  </div>

                  {/* Variants & Active Variant Content */}
                  <div
                    className="p-4 rounded-xl border space-y-3"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="text-[11px] font-semibold mr-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Variants:
                      </span>
                      {selectedItem.variants.map((v) => {
                        const active = v.id === activeVar?.id;
                        const isDef = v.id === selectedItem.defaultVariantId;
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
                            className="h-7 px-2.5 rounded-full border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "var(--bg-surface-subtle)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {isDef && <Check className="w-3 h-3 shrink-0" />}
                            <span>{v.name}</span>
                          </button>
                        );
                      })}

                      <button
                        type="button"
                        onClick={() => {
                          const newVarId = createResumeUid("var");
                          const cloned: ResumeBankItemVariant = activeVar
                            ? {
                                ...structuredCloneSafe(activeVar),
                                id: newVarId,
                                name: `Variant ${selectedItem.variants.length + 1}`,
                                bullets: activeVar.bullets.map((b) => ({
                                  ...b,
                                  id: createResumeUid("blt"),
                                })),
                                updatedAt: new Date().toISOString(),
                              }
                            : {
                                id: newVarId,
                                name: `Variant ${selectedItem.variants.length + 1}`,
                                summary: "",
                                bullets: [],
                                tags: [],
                                updatedAt: new Date().toISOString(),
                              };
                          updateItem(selectedItem.id, (it) => ({
                            ...it,
                            variants: [...it.variants, cloned],
                          }));
                          setSelectedVariantByItem((prev) => ({
                            ...prev,
                            [selectedItem.id]: newVarId,
                          }));
                        }}
                        className="h-7 px-2.5 rounded-full border border-dashed text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        <Copy className="w-3 h-3" />
                        <span>New Variant</span>
                      </button>
                    </div>

                    {activeVar && (
                      <div
                        className="p-3 rounded-xl border space-y-3"
                        style={{
                          backgroundColor: "var(--bg-surface-subtle)",
                          borderColor: "var(--border-subtle)",
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-[11px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Variant Name:
                            </span>
                            <input
                              type="text"
                              value={activeVar.name}
                              onChange={(e) =>
                                updateVariant(
                                  selectedItem.id,
                                  activeVar.id,
                                  (v) => ({ ...v, name: e.target.value }),
                                )
                              }
                              className="h-7 px-2 rounded-lg border text-xs font-medium outline-none w-44"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            />
                          </div>
                          <div className="flex items-center gap-1.5">
                            {selectedItem.defaultVariantId !== activeVar.id && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateItem(selectedItem.id, (it) => ({
                                    ...it,
                                    defaultVariantId: activeVar.id,
                                  }))
                                }
                                className="h-7 px-2 rounded-lg border text-[11px] font-medium cursor-pointer"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--text-secondary)",
                                }}
                              >
                                Set Default
                              </button>
                            )}
                            {selectedItem.variants.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateItem(selectedItem.id, (it) => {
                                    const remaining = it.variants.filter(
                                      (v) => v.id !== activeVar.id,
                                    );
                                    return {
                                      ...it,
                                      variants: remaining,
                                      defaultVariantId:
                                        it.defaultVariantId === activeVar.id
                                          ? remaining[0].id
                                          : it.defaultVariantId,
                                    };
                                  })
                                }
                                className="h-7 px-2 rounded-lg border text-[11px] cursor-pointer"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                  color: "var(--danger)",
                                }}
                              >
                                Remove Variant
                              </button>
                            )}
                          </div>
                        </div>

                        <textarea
                          value={activeVar.summary}
                          onChange={(e) =>
                            updateVariant(
                              selectedItem.id,
                              activeVar.id,
                              (v) => ({ ...v, summary: e.target.value }),
                            )
                          }
                          rows={selectedItem.kind === "summary" ? 4 : 2}
                          placeholder={
                            selectedItem.kind === "summary"
                              ? "Write tailored professional summary…"
                              : "Optional brief summary / context…"
                          }
                          className="w-full p-2.5 rounded-lg border text-xs leading-relaxed outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />

                        {selectedItem.kind !== "summary" &&
                          selectedItem.kind !== "skills" && (
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between">
                                <span
                                  className="text-[11px] font-medium"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  Impact Bullets ({activeVar.bullets.length})
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateVariant(
                                      selectedItem.id,
                                      activeVar.id,
                                      (v) => ({
                                        ...v,
                                        bullets: [
                                          ...v.bullets,
                                          {
                                            id: createResumeUid("blt"),
                                            text: "",
                                          },
                                        ],
                                      }),
                                    )
                                  }
                                  className="text-[11px] font-semibold cursor-pointer"
                                  style={{ color: "var(--accent)" }}
                                >
                                  + Add Bullet
                                </button>
                              </div>

                              {activeVar.bullets.map((b, bIdx) => (
                                <div
                                  key={b.id}
                                  draggable
                                  onDragStart={() => setDragBulletIdx(bIdx)}
                                  onDragOver={(e) => e.preventDefault()}
                                  onDrop={() => {
                                    if (dragBulletIdx !== null) {
                                      updateVariant(
                                        selectedItem.id,
                                        activeVar.id,
                                        (v) => ({
                                          ...v,
                                          bullets: reorderArr(
                                            v.bullets,
                                            dragBulletIdx,
                                            bIdx,
                                          ),
                                        }),
                                      );
                                    }
                                    setDragBulletIdx(null);
                                  }}
                                  onDragEnd={() => setDragBulletIdx(null)}
                                  className="flex items-start gap-1.5"
                                >
                                  <span className="cursor-grab pt-2 text-[var(--text-muted)]">
                                    <GripVertical className="w-3.5 h-3.5" />
                                  </span>
                                  <textarea
                                    value={b.text}
                                    onChange={(e) =>
                                      updateVariant(
                                        selectedItem.id,
                                        activeVar.id,
                                        (v) => ({
                                          ...v,
                                          bullets: v.bullets.map((bl) =>
                                            bl.id === b.id
                                              ? { ...bl, text: e.target.value }
                                              : bl,
                                          ),
                                        }),
                                      )
                                    }
                                    rows={2}
                                    placeholder="Led X to achieve Y by doing Z…"
                                    className="flex-1 p-2 rounded-lg border text-xs leading-snug outline-none focus:border-[var(--accent)]"
                                    style={{
                                      backgroundColor: "var(--bg-surface)",
                                      borderColor: "var(--border-subtle)",
                                    }}
                                  />
                                  <div className="flex flex-col gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={bIdx === 0}
                                      onClick={() =>
                                        updateVariant(
                                          selectedItem.id,
                                          activeVar.id,
                                          (v) => ({
                                            ...v,
                                            bullets: reorderArr(
                                              v.bullets,
                                              bIdx,
                                              bIdx - 1,
                                            ),
                                          }),
                                        )
                                      }
                                      className="h-6 w-6 rounded border flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                      style={{
                                        borderColor: "var(--border-subtle)",
                                      }}
                                      aria-label="Move bullet up"
                                    >
                                      <ArrowUp className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={
                                        bIdx === activeVar.bullets.length - 1
                                      }
                                      onClick={() =>
                                        updateVariant(
                                          selectedItem.id,
                                          activeVar.id,
                                          (v) => ({
                                            ...v,
                                            bullets: reorderArr(
                                              v.bullets,
                                              bIdx,
                                              bIdx + 1,
                                            ),
                                          }),
                                        )
                                      }
                                      className="h-6 w-6 rounded border flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                      style={{
                                        borderColor: "var(--border-subtle)",
                                      }}
                                      aria-label="Move bullet down"
                                    >
                                      <ArrowDown className="w-3 h-3" />
                                    </button>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      updateVariant(
                                        selectedItem.id,
                                        activeVar.id,
                                        (v) => ({
                                          ...v,
                                          bullets: v.bullets.filter(
                                            (bl) => bl.id !== b.id,
                                          ),
                                        }),
                                      )
                                    }
                                    className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer"
                                    style={{ color: "var(--danger)" }}
                                    aria-label="Delete bullet"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          )}

                        <label className="block space-y-1">
                          <span
                            className="text-[11px] font-medium block"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {selectedItem.kind === "skills"
                              ? "Skills (comma-separated)"
                              : "Tags (comma-separated)"}
                          </span>
                          <input
                            type="text"
                            value={activeVar.tags.join(", ")}
                            onChange={(e) =>
                              updateVariant(
                                selectedItem.id,
                                activeVar.id,
                                (v) => ({
                                  ...v,
                                  tags: e.target.value
                                    .split(",")
                                    .map((t) => t.trim())
                                    .filter(Boolean),
                                }),
                              )
                            }
                            placeholder="TypeScript, React, Systems Design"
                            className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)]"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>

                  {/* Subtle Usage Count & Clickable Linked Resumes */}
                  <div
                    className="p-4 rounded-xl border space-y-2.5"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold flex items-center gap-1.5">
                        <Link2
                          className="w-3.5 h-3.5"
                          style={{ color: "var(--accent)" }}
                        />
                        <span>
                          Reused in {linkedResumes.length}{" "}
                          {linkedResumes.length === 1 ? "resume" : "resumes"}
                        </span>
                      </span>
                    </div>

                    {linkedResumes.length === 0 ? (
                      <p
                        className="text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Not linked to any resume yet. Open a resume and click
                        &ldquo;Link Piece&rdquo; to reuse this item.
                      </p>
                    ) : (
                      <div className="space-y-1.5">
                        {linkedResumes.map((r) => {
                          const st =
                            RESUME_STATUS_MAP[r.status] ??
                            RESUME_STATUS_MAP.drafting;
                          const matchedEntries = r.sections
                            .flatMap((s) => s.entries)
                            .filter((e) => e.bankItemId === selectedItem.id);
                          const hasOverride = matchedEntries.some((e) =>
                            Boolean(e.override),
                          );
                          const usedVarName =
                            selectedItem.variants.find(
                              (v) => v.id === matchedEntries[0]?.variantId,
                            )?.name ?? "Default";

                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => onOpenResume(r.id)}
                              className="w-full px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-left hover:bg-[var(--bg-surface-subtle)] cursor-pointer transition-colors"
                              style={{ borderColor: "var(--border-subtle)" }}
                            >
                              <div className="min-w-0 flex-1">
                                <div className="text-xs font-semibold truncate flex items-center gap-2">
                                  <span
                                    className="w-1.5 h-1.5 rounded-full shrink-0"
                                    style={{ backgroundColor: st.color }}
                                  />
                                  <span className="truncate">{r.title}</span>
                                </div>
                                <div
                                  className="text-[11px] truncate pl-3.5"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  Variant: {usedVarName}
                                  {hasOverride ? " · Local override" : " · Live"}
                                  {r.companyName ? ` · ${r.companyName}` : ""}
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
                </div>
              );
            })()
          )}
        </div>
      </main>
    </div>
  );
};
