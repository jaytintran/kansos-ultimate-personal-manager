import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  GripVertical,
  LayoutGrid,
  Plus,
  Search,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type {
  BioCustomEntryItem,
  BioCustomKvItem,
  BioCustomProseItem,
  BioCustomSection,
  BioCustomStructure,
  BioCustomTagItem,
  DossierBio,
  DossierResume,
} from "../../../types/dossier";
import {
  cloneDossierSafe,
  dossierUid,
  propagateBioItemToResumes,
} from "../../../lib/dossierUtils";
import { getCustomFieldLabels } from "../../../lib/dossierCustomPresets";
import { CustomItemEditor, type CustomItemEditorValue } from "../CustomItemEditor";
import {
  BioTwoPaneShell,
  BioUsagePill,
  DraftInput,
  reorderById,
  useBioListDnd,
  type BioUsageEntry,
} from "./bioWorkspaceShared";

const STRUCTURE_LABEL: Record<BioCustomStructure, string> = {
  entries: "Entries",
  tags: "Tag Groups",
  prose: "Prose",
  kv: "Key-Value",
};

function getSectionItemCount(cs: BioCustomSection): number {
  if (cs.structure === "entries") return cs.entries.length;
  if (cs.structure === "tags") return cs.tags.length;
  if (cs.structure === "prose") return cs.prose.length;
  return cs.kv.length;
}

/**
 * Debounced wrapper around CustomItemEditor so typing inside custom section
 * items never triggers full Bio + resume propagation per keystroke.
 */
const DebouncedCustomItemEditor: React.FC<{
  initialValue: CustomItemEditorValue;
  fields: ReturnType<typeof getCustomFieldLabels>;
  onCommitPatch: (patch: Partial<CustomItemEditorValue>) => void;
}> = ({ initialValue, fields, onCommitPatch }) => {
  const [localVal, setLocalVal] = useState<CustomItemEditorValue>(initialValue);
  const pendingRef = useRef<Partial<CustomItemEditorValue>>({});
  const timerRef = useRef<number | null>(null);
  const commitRef = useRef(onCommitPatch);
  commitRef.current = onCommitPatch;

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (Object.keys(pendingRef.current).length > 0) {
      const toSend = pendingRef.current;
      pendingRef.current = {};
      commitRef.current(toSend);
    }
  }, []);

  useEffect(() => () => flush(), [flush]);

  const handleChange = (patch: Partial<CustomItemEditorValue>) => {
    setLocalVal((prev) => ({ ...prev, ...patch }));
    pendingRef.current = { ...pendingRef.current, ...patch };
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(flush, 350);
  };

  return (
    <div onBlurCapture={flush}>
      <CustomItemEditor
        value={localVal}
        fields={fields}
        onChange={handleChange}
      />
    </div>
  );
};

interface BioCustomWorkspaceProps {
  bio: DossierBio;
  resumes: DossierResume[];
  usageIndex: Map<string, BioUsageEntry[]>;
  globalSearchQuery: string;
  pinnedOnly: boolean;
  jumpId?: string | null;
  jumpNonce?: number | null;
  onCommit: (nextBio: DossierBio, nextResumes?: DossierResume[]) => void;
  onOpenResume: (resumeId: string) => void;
  onToast: (text: string, tone?: "neutral" | "success" | "error") => void;
}

export const BioCustomWorkspace = memo<BioCustomWorkspaceProps>(
  ({
    bio,
    resumes,
    usageIndex,
    globalSearchQuery,
    pinnedOnly,
    jumpId,
    jumpNonce,
    onCommit,
    onOpenResume,
    onToast,
  }) => {
    const [selectedSectionId, setSelectedSectionId] = useState<string | null>(
      () => bio.customSections[0]?.id ?? null,
    );
    const [localSearch, setLocalSearch] = useState("");
    const [mobileOpen, setMobileOpen] = useState(false);
    const [newTitle, setNewTitle] = useState("");
    const [newStructure, setNewStructure] =
      useState<BioCustomStructure>("entries");
    const [addingSection, setAddingSection] = useState(false);

    const [f1, setF1] = useState("");
    const [f2, setF2] = useState("");
    const [f3, setF3] = useState("");

    const bioRef = useRef(bio);
    bioRef.current = bio;
    const resumesRef = useRef(resumes);
    resumesRef.current = resumes;

    const query = (localSearch || globalSearchQuery).trim().toLowerCase();

    const visibleSections = useMemo(() => {
      return bio.customSections.filter((cs) => {
        if (!query) return true;
        if (cs.title.toLowerCase().includes(query)) return true;
        if (cs.entries.some((e) => e.title.toLowerCase().includes(query) || e.subtitle.toLowerCase().includes(query))) return true;
        if (cs.tags.some((t) => t.groupName.toLowerCase().includes(query) || t.items.some((x) => x.name.toLowerCase().includes(query)))) return true;
        if (cs.prose.some((p) => p.heading.toLowerCase().includes(query) || p.body.toLowerCase().includes(query))) return true;
        if (cs.kv.some((k) => k.label.toLowerCase().includes(query) || k.value.toLowerCase().includes(query))) return true;
        return false;
      });
    }, [bio.customSections, query]);

    const lastJumpRef = useRef<number | null>(null);
    useEffect(() => {
      if (!jumpId || jumpNonce == null || lastJumpRef.current === jumpNonce) return;
      const match = bio.customSections.find(
        (cs) =>
          cs.id === jumpId ||
          cs.entries.some((e) => e.id === jumpId) ||
          cs.tags.some((t) => t.id === jumpId) ||
          cs.prose.some((p) => p.id === jumpId) ||
          cs.kv.some((k) => k.id === jumpId),
      );
      if (!match) return;
      lastJumpRef.current = jumpNonce;
      setLocalSearch("");
      setSelectedSectionId(match.id);
    }, [jumpId, jumpNonce, bio.customSections]);

    const selectedSection = useMemo(
      () =>
        selectedSectionId
          ? bio.customSections.find((cs) => cs.id === selectedSectionId) ?? null
          : null,
      [bio.customSections, selectedSectionId],
    );

    const sectionUsageMap = useMemo(() => {
      const map = new Map<string, BioUsageEntry[]>();
      for (const cs of bio.customSections) {
        const seen = new Map<string, BioUsageEntry>();
        const addEntries = (list?: BioUsageEntry[]) => {
          if (!list) return;
          for (const item of list) {
            if (!seen.has(item.id)) seen.set(item.id, item);
          }
        };
        addEntries(usageIndex.get(cs.id));
        for (const e of cs.entries) addEntries(usageIndex.get(e.id));
        for (const t of cs.tags) addEntries(usageIndex.get(t.id));
        for (const p of cs.prose) addEntries(usageIndex.get(p.id));
        for (const k of cs.kv) addEntries(usageIndex.get(k.id));
        map.set(cs.id, [...seen.values()]);
      }
      return map;
    }, [bio.customSections, usageIndex]);

    const updateSection = useCallback(
      (sectionId: string, nextSec: BioCustomSection, changedBioId?: string) => {
        const curBio = bioRef.current;
        const nextBio: DossierBio = {
          ...curBio,
          customSections: curBio.customSections.map((cs) =>
            cs.id === sectionId ? nextSec : cs,
          ),
        };
        if (changedBioId) {
          onCommit(
            nextBio,
            propagateBioItemToResumes(nextBio, changedBioId, resumesRef.current),
          );
        } else {
          onCommit(nextBio);
        }
      },
      [onCommit],
    );

    const handleCreateSection = (e: React.FormEvent) => {
      e.preventDefault();
      const title = newTitle.trim();
      if (!title) return;
      const curBio = bioRef.current;
      const created: BioCustomSection = {
        id: dossierUid("csec"),
        title,
        structure: newStructure,
        entries: [],
        tags: [],
        prose: [],
        kv: [],
        updatedAt: new Date().toISOString(),
      };
      onCommit({ ...curBio, customSections: [...curBio.customSections, created] });
      setSelectedSectionId(created.id);
      setNewTitle("");
      setAddingSection(false);
      setMobileOpen(false);
      onToast(`Created "${title}"`, "success");
    };

    const handleDeleteSection = useCallback(
      (sectionId: string) => {
        const curBio = bioRef.current;
        const target = curBio.customSections.find((cs) => cs.id === sectionId);
        const remaining = curBio.customSections.filter((cs) => cs.id !== sectionId);
        onCommit({ ...curBio, customSections: remaining });
        setSelectedSectionId((prev) =>
          prev === sectionId ? (remaining[0]?.id ?? null) : prev,
        );
        onToast(`Deleted "${target?.title || "section"}"`, "neutral");
      },
      [onCommit, onToast],
    );

    const handleAddQuickItem = (e: React.FormEvent) => {
      e.preventDefault();
      if (!selectedSection) return;
      if (!f1.trim() && !f2.trim() && !f3.trim()) return;
      const now = new Date().toISOString();
      const copy = cloneDossierSafe(selectedSection);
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

      updateSection(selectedSection.id, copy);
      setF1("");
      setF2("");
      setF3("");
      onToast("Added item", "success");
    };

    const dnd = useBioListDnd({
      onReorderRow: (draggedId, targetId, pos) => {
        const curBio = bioRef.current;
        onCommit({
          ...curBio,
          customSections: reorderById(
            curBio.customSections,
            draggedId,
            targetId,
            pos,
          ),
        });
      },
    });

    const sidebar = (
      <div className="flex-1 min-h-0 flex flex-col">
        <div
          className="shrink-0 p-3 border-b space-y-2"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-semibold uppercase tracking-wider"
              style={{ color: "var(--text-muted)" }}
            >
              Custom Sections ({visibleSections.length})
            </span>
            <button
              type="button"
              onClick={() => setAddingSection((v) => !v)}
              className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New</span>
            </button>
          </div>

          {addingSection && (
            <form
              onSubmit={handleCreateSection}
              className="p-2 rounded-lg border space-y-1.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <input
                type="text"
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Section title..."
                className="w-full h-8 px-2.5 rounded border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                style={{ borderColor: "var(--border-subtle)" }}
              />
              <div className="flex items-center gap-1.5">
                <select
                  value={newStructure}
                  onChange={(e) =>
                    setNewStructure(e.target.value as BioCustomStructure)
                  }
                  className="flex-1 h-7 px-2 rounded border text-[11px] bg-transparent focus:outline-none cursor-pointer"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <option value="entries">Entry Cards</option>
                  <option value="tags">Tag Groups</option>
                  <option value="prose">Freeform Text</option>
                  <option value="kv">Key-Value Pairs</option>
                </select>
                <button
                  type="submit"
                  className="h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div
            className="h-8 px-2.5 rounded-lg border flex items-center gap-1.5"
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
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Filter sections..."
              className="w-full bg-transparent text-xs focus:outline-none"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch("")}
                className="cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              setSelectedSectionId(null);
              setMobileOpen(false);
            }}
            className="w-full px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 text-xs font-medium cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              backgroundColor:
                selectedSectionId === null ? "var(--accent-soft)" : "transparent",
              color:
                selectedSectionId === null
                  ? "var(--accent)"
                  : "var(--text-secondary)",
            }}
          >
            <span className="inline-flex items-center gap-2">
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>All sections</span>
            </span>
            <span className="text-[11px] tabular-nums opacity-75">
              {visibleSections.length}
            </span>
          </button>

          <div
            className="my-1.5 border-t"
            style={{ borderColor: "var(--border-subtle)" }}
          />

          {visibleSections.map((cs) => {
            const active = selectedSectionId === cs.id;
            const insertPos =
              dnd.dropTarget?.kind === "row" &&
              dnd.dropTarget.targetId === cs.id
                ? dnd.dropTarget.position
                : null;
            const isDragging = dnd.activeDrag?.item.id === cs.id;

            return (
              <div
                key={cs.id}
                ref={(el) => dnd.registerRowRef(cs.id, el)}
                onClick={() => {
                  setSelectedSectionId(cs.id);
                  setMobileOpen(false);
                }}
                className="group relative flex items-center gap-1.5 px-1.5 py-2 rounded-lg cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: active ? "var(--accent-soft)" : "transparent",
                  opacity: isDragging ? 0.35 : 1,
                }}
              >
                {insertPos && (
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute left-1.5 right-1.5 h-[2px] rounded-full ${
                      insertPos === "before" ? "-top-px" : "-bottom-px"
                    }`}
                    style={{ backgroundColor: "var(--accent)" }}
                  />
                )}
                <span
                  onPointerDown={(e) =>
                    dnd.startDrag(
                      { id: cs.id, label: cs.title || "Custom Section" },
                      e,
                    )
                  }
                  onClick={(e) => e.stopPropagation()}
                  className="p-0.5 rounded opacity-30 group-hover:opacity-80 cursor-grab active:cursor-grabbing shrink-0 touch-none"
                  style={{ color: "var(--text-muted)" }}
                  title="Drag to reorder"
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </span>

                <div className="min-w-0 flex-1">
                  <div
                    className="text-xs font-medium truncate"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-primary)",
                    }}
                  >
                    {cs.title || "Untitled Section"}
                  </div>
                  <div
                    className="text-[11px] truncate"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {STRUCTURE_LABEL[cs.structure]} · {getSectionItemCount(cs)}{" "}
                    items
                  </div>
                </div>

                <BioUsagePill
                  entries={sectionUsageMap.get(cs.id)}
                  onOpenResume={onOpenResume}
                  compact
                />
              </div>
            );
          })}

          {visibleSections.length === 0 && (
            <div
              className="px-3 py-6 text-center text-xs"
              style={{ color: "var(--text-muted)" }}
            >
              No custom sections yet.
            </div>
          )}
        </div>
      </div>
    );

    const renderItemCardHeader = (
      itemId: string,
      titleLabel: string,
      pinned: boolean | undefined,
      onTogglePin: () => void,
      onDelete: () => void,
    ) => (
      <div
        className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b"
        style={{ borderColor: "var(--border-subtle)" }}
      >
        <span
          className="text-xs font-semibold truncate"
          style={{ color: "var(--text-primary)" }}
        >
          {titleLabel || "Untitled Entry"}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          <BioUsagePill
            entries={usageIndex.get(itemId)}
            onOpenResume={onOpenResume}
          />
          <button
            type="button"
            onClick={onTogglePin}
            className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: pinned ? "var(--accent)" : "var(--text-muted)" }}
            title={pinned ? "Unstar" : "Star"}
          >
            <Star className={`w-3.5 h-3.5 ${pinned ? "fill-current" : ""}`} />
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="h-7 w-7 rounded-md flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-muted)" }}
            title="Delete item"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );

    const fields = selectedSection
      ? getCustomFieldLabels(undefined, selectedSection.title)
      : null;

    return (
      <>
        <BioTwoPaneShell
          mobileLabel="Custom Sections"
          mobileOpen={mobileOpen}
          onSetMobileOpen={setMobileOpen}
          sidebar={sidebar}
        >
          {selectedSection && fields ? (
            <div
              key={selectedSection.id}
              data-search-target-id={selectedSection.id}
              className="w-full space-y-5 pb-12"
            >
              {/* Section Header */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1 min-w-[200px] space-y-1">
                  <div
                    className="text-[11px] font-medium uppercase tracking-wider"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Custom Section · {STRUCTURE_LABEL[selectedSection.structure]}
                  </div>
                  <DraftInput
                    value={selectedSection.title}
                    onCommit={(title) =>
                      updateSection(selectedSection.id, {
                        ...selectedSection,
                        title,
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    placeholder="Section title"
                    className="text-base font-semibold h-10 max-w-md"
                  />
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <BioUsagePill
                    entries={sectionUsageMap.get(selectedSection.id)}
                    onOpenResume={onOpenResume}
                  />
                  <button
                    type="button"
                    onClick={() => handleDeleteSection(selectedSection.id)}
                    className="h-8 px-2.5 rounded-lg border text-xs inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete section</span>
                  </button>
                </div>
              </div>

              {/* Quick Add Form */}
              <form
                onSubmit={handleAddQuickItem}
                className="rounded-xl border p-3.5 flex flex-wrap items-center gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
              >
                <input
                  type="text"
                  value={f1}
                  onChange={(e) => setF1(e.target.value)}
                  placeholder={
                    selectedSection.structure === "entries"
                      ? fields.primaryPlaceholder || "Title..."
                      : selectedSection.structure === "tags"
                        ? "Group name..."
                        : selectedSection.structure === "prose"
                          ? "Heading..."
                          : "Label..."
                  }
                  className="flex-1 min-w-[140px] h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                <input
                  type="text"
                  value={f2}
                  onChange={(e) => setF2(e.target.value)}
                  placeholder={
                    selectedSection.structure === "entries"
                      ? fields.secondaryPlaceholder || "Issuer / subtitle..."
                      : selectedSection.structure === "tags"
                        ? "Comma-separated tags..."
                        : selectedSection.structure === "prose"
                          ? "Note text..."
                          : "Value..."
                  }
                  className="flex-1 min-w-[140px] h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{ borderColor: "var(--border-subtle)" }}
                />
                {(selectedSection.structure === "entries" ||
                  selectedSection.structure === "kv") && (
                  <input
                    type="text"
                    value={f3}
                    onChange={(e) => setF3(e.target.value)}
                    placeholder={
                      selectedSection.structure === "entries"
                        ? "Dates..."
                        : "Detail (optional)..."
                    }
                    className="w-36 h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />
                )}
                <button
                  type="submit"
                  className="h-9 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>

              {/* Items List */}
              {getSectionItemCount(selectedSection) === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-12 text-center text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No items in "{selectedSection.title}" yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {selectedSection.structure === "entries" &&
                    selectedSection.entries
                      .filter((it) => !pinnedOnly || it.pinned)
                      .map((it: BioCustomEntryItem) => {
                        const patchItem = (patch: Partial<BioCustomEntryItem>) => {
                          updateSection(
                            selectedSection.id,
                            {
                              ...selectedSection,
                              entries: selectedSection.entries.map((x) =>
                                x.id === it.id
                                  ? {
                                      ...x,
                                      ...patch,
                                      updatedAt: new Date().toISOString(),
                                    }
                                  : x,
                              ),
                            },
                            it.id,
                          );
                        };
                        return (
                          <div
                            key={it.id}
                            data-search-target-id={it.id}
                            className="p-4 rounded-xl border"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            {renderItemCardHeader(
                              it.id,
                              it.title,
                              it.pinned,
                              () => patchItem({ pinned: !it.pinned }),
                              () =>
                                updateSection(selectedSection.id, {
                                  ...selectedSection,
                                  entries: selectedSection.entries.filter(
                                    (x) => x.id !== it.id,
                                  ),
                                }),
                            )}
                            <DebouncedCustomItemEditor
                              key={it.id}
                              initialValue={{
                                structure: "entries",
                                title: it.title,
                                subtitle: it.subtitle,
                                dates: it.dates,
                                bullets: it.bullets,
                              }}
                              fields={fields}
                              onCommitPatch={(patch) => {
                                const nextPatch: Partial<BioCustomEntryItem> = {};
                                if (patch.title !== undefined)
                                  nextPatch.title = patch.title;
                                if (patch.subtitle !== undefined)
                                  nextPatch.subtitle = patch.subtitle;
                                if (patch.dates !== undefined)
                                  nextPatch.dates = patch.dates;
                                if (patch.bullets !== undefined)
                                  nextPatch.bullets = patch.bullets;
                                patchItem(nextPatch);
                              }}
                            />
                          </div>
                        );
                      })}

                  {selectedSection.structure === "tags" &&
                    selectedSection.tags
                      .filter((t) => !pinnedOnly || t.pinned)
                      .map((t: BioCustomTagItem) => {
                        const patchItem = (patch: Partial<BioCustomTagItem>) => {
                          updateSection(
                            selectedSection.id,
                            {
                              ...selectedSection,
                              tags: selectedSection.tags.map((x) =>
                                x.id === t.id
                                  ? {
                                      ...x,
                                      ...patch,
                                      updatedAt: new Date().toISOString(),
                                    }
                                  : x,
                              ),
                            },
                            t.id,
                          );
                        };
                        return (
                          <div
                            key={t.id}
                            data-search-target-id={t.id}
                            className="p-4 rounded-xl border"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            {renderItemCardHeader(
                              t.id,
                              t.groupName,
                              t.pinned,
                              () => patchItem({ pinned: !t.pinned }),
                              () =>
                                updateSection(selectedSection.id, {
                                  ...selectedSection,
                                  tags: selectedSection.tags.filter(
                                    (x) => x.id !== t.id,
                                  ),
                                }),
                            )}
                            <DebouncedCustomItemEditor
                              key={t.id}
                              initialValue={{
                                structure: "tags",
                                groupName: t.groupName,
                                tagNames: t.items.map((x) => x.name),
                              }}
                              fields={fields}
                              onCommitPatch={(patch) => {
                                const nextPatch: Partial<BioCustomTagItem> = {};
                                if (patch.groupName !== undefined)
                                  nextPatch.groupName = patch.groupName;
                                if (patch.tagNames !== undefined) {
                                  nextPatch.items = patch.tagNames.map((name) => {
                                    const existing = t.items.find(
                                      (prev) => prev.name === name,
                                    );
                                    return (
                                      existing ?? { id: dossierUid("tag"), name }
                                    );
                                  });
                                }
                                patchItem(nextPatch);
                              }}
                            />
                          </div>
                        );
                      })}

                  {selectedSection.structure === "prose" &&
                    selectedSection.prose
                      .filter((p) => !pinnedOnly || p.pinned)
                      .map((p: BioCustomProseItem) => {
                        const patchItem = (patch: Partial<BioCustomProseItem>) => {
                          updateSection(
                            selectedSection.id,
                            {
                              ...selectedSection,
                              prose: selectedSection.prose.map((x) =>
                                x.id === p.id
                                  ? {
                                      ...x,
                                      ...patch,
                                      updatedAt: new Date().toISOString(),
                                    }
                                  : x,
                              ),
                            },
                            p.id,
                          );
                        };
                        return (
                          <div
                            key={p.id}
                            data-search-target-id={p.id}
                            className="p-4 rounded-xl border"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            {renderItemCardHeader(
                              p.id,
                              p.heading || "Freeform Note",
                              p.pinned,
                              () => patchItem({ pinned: !p.pinned }),
                              () =>
                                updateSection(selectedSection.id, {
                                  ...selectedSection,
                                  prose: selectedSection.prose.filter(
                                    (x) => x.id !== p.id,
                                  ),
                                }),
                            )}
                            <DebouncedCustomItemEditor
                              key={p.id}
                              initialValue={{
                                structure: "prose",
                                heading: p.heading,
                                body: p.body,
                              }}
                              fields={fields}
                              onCommitPatch={(patch) => {
                                const nextPatch: Partial<BioCustomProseItem> = {};
                                if (patch.heading !== undefined)
                                  nextPatch.heading = patch.heading;
                                if (patch.body !== undefined)
                                  nextPatch.body = patch.body;
                                patchItem(nextPatch);
                              }}
                            />
                          </div>
                        );
                      })}

                  {selectedSection.structure === "kv" &&
                    selectedSection.kv
                      .filter((k) => !pinnedOnly || k.pinned)
                      .map((k: BioCustomKvItem) => {
                        const patchItem = (patch: Partial<BioCustomKvItem>) => {
                          updateSection(
                            selectedSection.id,
                            {
                              ...selectedSection,
                              kv: selectedSection.kv.map((x) =>
                                x.id === k.id
                                  ? {
                                      ...x,
                                      ...patch,
                                      updatedAt: new Date().toISOString(),
                                    }
                                  : x,
                              ),
                            },
                            k.id,
                          );
                        };
                        return (
                          <div
                            key={k.id}
                            data-search-target-id={k.id}
                            className="p-4 rounded-xl border"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--border-subtle)",
                            }}
                          >
                            {renderItemCardHeader(
                              k.id,
                              k.label || "Key-Value Entry",
                              k.pinned,
                              () => patchItem({ pinned: !k.pinned }),
                              () =>
                                updateSection(selectedSection.id, {
                                  ...selectedSection,
                                  kv: selectedSection.kv.filter(
                                    (x) => x.id !== k.id,
                                  ),
                                }),
                            )}
                            <DebouncedCustomItemEditor
                              key={k.id}
                              initialValue={{
                                structure: "kv",
                                label: k.label,
                                value: k.value,
                                detail: k.detail,
                              }}
                              fields={fields}
                              onCommitPatch={(patch) => {
                                const nextPatch: Partial<BioCustomKvItem> = {};
                                if (patch.label !== undefined)
                                  nextPatch.label = patch.label;
                                if (patch.value !== undefined)
                                  nextPatch.value = patch.value;
                                if (patch.detail !== undefined)
                                  nextPatch.detail = patch.detail;
                                patchItem(nextPatch);
                              }}
                            />
                          </div>
                        );
                      })}
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-4 pb-12">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold tracking-tight">
                    Custom Sections
                  </h2>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Select a section on the left to manage its items, or create a new one.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setAddingSection(true)}
                  className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Section</span>
                </button>
              </div>

              {visibleSections.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed py-14 text-center text-xs"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-muted)",
                  }}
                >
                  No custom sections created yet.
                </div>
              ) : (
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
                  {visibleSections.map((cs) => (
                    <div
                      key={cs.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => setSelectedSectionId(cs.id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedSectionId(cs.id);
                        }
                      }}
                      className="rounded-xl border p-4 text-left space-y-1.5 cursor-pointer transition-colors hover:border-[var(--accent)]"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold truncate">
                          {cs.title || "Untitled Section"}
                        </span>
                        <BioUsagePill
                          entries={sectionUsageMap.get(cs.id)}
                          onOpenResume={onOpenResume}
                          compact
                        />
                      </div>
                      <div
                        className="text-xs"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {STRUCTURE_LABEL[cs.structure]} ·{" "}
                        {getSectionItemCount(cs)} item
                        {getSectionItemCount(cs) === 1 ? "" : "s"}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </BioTwoPaneShell>
        {dnd.dragGhost}
      </>
    );
  },
);
BioCustomWorkspace.displayName = "BioCustomWorkspace";
