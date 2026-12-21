import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowDownAZ,
  ArrowUpDown,
  Check,
  ChevronDown,
  ChevronRight,
  Eye,
  EyeOff,
  FolderPlus,
  GripVertical,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import type {
  BioSkillGroup,
  BioSkillToken,
  BioSkillTrack,
  ResumeDisplayConfig,
  ResumeSection,
  ResumeSkillCategoryStyle,
  ResumeSkillChipStyle,
  ResumeSkillItem,
  ResumeSkillSeparator,
  ResumeSkillsLayout,
  ResumeSkillsSectionConfig,
} from "../../types/dossier";
import {
  DEFAULT_SKILL_TRACKS,
  dossierUid,
  slotSkillFromBio,
} from "../../lib/dossierUtils";
import {
  BioSyncStatusChip,
  DossierInsertionLine,
  DossierToolbarBtn,
} from "./DossierUi";
import type { DossierDragItemMeta, useDossierDnd } from "./useDossierDnd";
import { LevelUpSkillsImportModal } from "./LevelUpSkillsImportModal";

interface ResumeSkillsEditorProps {
  sec: ResumeSection;
  display: ResumeDisplayConfig;
  dnd: ReturnType<typeof useDossierDnd>;
  allBioSkills: { token: BioSkillToken; group: BioSkillGroup }[];
  bioSkillTracks?: BioSkillTrack[];
  onUpdateSection: (updater: (sec: ResumeSection) => ResumeSection) => void;
  onUpdateSkillItem: (
    itemId: string,
    updater: (prev: ResumeSkillItem) => ResumeSkillItem,
  ) => void;
  onToggleLinkSkill: (item: ResumeSkillItem) => void;
  onSaveSkillToBio: (item: ResumeSkillItem) => void;
  onSyncCategoryToBio: (categoryName: string) => void;
  onOpenSlotBio: (triggerEl?: HTMLElement | null) => void;
}

const PROFICIENCY_LABELS: Record<1 | 2 | 3 | 4 | 5, string> = {
  1: "Familiar",
  2: "Working",
  3: "Proficient",
  4: "Advanced",
  5: "Expert",
};

export const ResumeSkillsEditor: React.FC<ResumeSkillsEditorProps> = ({
  sec,
  display,
  dnd,
  allBioSkills,
  bioSkillTracks,
  onUpdateSection,
  onUpdateSkillItem,
  onToggleLinkSkill,
  onSaveSkillToBio,
  onSyncCategoryToBio,
  onOpenSlotBio,
}) => {
  const skills = sec.items as ResumeSkillItem[];
  const cfg = sec.skillsConfig ?? {};

  const [quickInput, setQuickInput] = useState("");
  const [quickTargetCat, setQuickTargetCat] = useState("");
  const [newCatOpen, setNewCatOpen] = useState(false);
  const [newCatInput, setNewCatInput] = useState("");
  const [displayPanelOpen, setDisplayPanelOpen] = useState(false);
  const [levelUpImportOpen, setLevelUpImportOpen] = useState(false);

  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [catInputs, setCatInputs] = useState<Record<string, string>>({});
  const [editingCatName, setEditingCatName] = useState<string | null>(null);
  const [editingCatDraft, setEditingCatDraft] = useState("");
  const [confirmDeleteCat, setConfirmDeleteCat] = useState<string | null>(null);

  const [selectedSkillId, setSelectedSkillId] = useState<string | null>(null);
  const [inspectorNewCatMode, setInspectorNewCatMode] = useState(false);
  const [inspectorNewCatDraft, setInspectorNewCatDraft] = useState("");

  // Compute ordered categories from cfg.categoryOrder + skills present
  const categoryBuckets = useMemo(() => {
    const map = new Map<string, ResumeSkillItem[]>();
    const canonicalByLower = new Map<string, string>();

    const registerName = (raw: string) => {
      const clean = raw.trim() || "General";
      const lower = clean.toLowerCase();
      if (!canonicalByLower.has(lower)) {
        canonicalByLower.set(lower, clean);
        map.set(clean, []);
      }
      return canonicalByLower.get(lower)!;
    };

    for (const orderedName of cfg.categoryOrder ?? []) {
      registerName(orderedName);
    }
    for (const sk of skills) {
      const canon = registerName(sk.category || "General");
      map.get(canon)!.push(sk);
    }

    return Array.from(map.entries()).map(([name, items]) => ({ name, items }));
  }, [cfg.categoryOrder, skills]);

  const categoryNames = useMemo(
    () => categoryBuckets.map((b) => b.name),
    [categoryBuckets],
  );

  // Sync quick target category if current target removed
  useEffect(() => {
    if (quickTargetCat && categoryNames.includes(quickTargetCat)) return;
    setQuickTargetCat(categoryNames[0] ?? "General");
  }, [categoryNames, quickTargetCat]);

  // Clear selected skill if deleted
  const selectedSkill = useMemo(
    () => skills.find((s) => s.id === selectedSkillId) ?? null,
    [skills, selectedSkillId],
  );

  // Register DnD container orders & axes for categories + per-category chip grids
  useEffect(() => {
    const catContainerId = `skillcat:${sec.id}`;
    dnd.setContainerOrder(
      catContainerId,
      categoryBuckets.map((b) => encodeURIComponent(b.name)),
    );
    dnd.setContainerAxis(catContainerId, "vertical");

    for (const bucket of categoryBuckets) {
      const chipContainerId = `skill:${sec.id}:${encodeURIComponent(bucket.name)}`;
      dnd.setContainerOrder(
        chipContainerId,
        bucket.items.map((it) => it.id),
      );
      dnd.setContainerAxis(chipContainerId, "grid");
    }
  }, [dnd, sec.id, categoryBuckets]);

  const hiddenCatSet = useMemo(
    () =>
      new Set(
        (cfg.hiddenCategories ?? []).map((c) => c.trim().toLowerCase()),
      ),
    [cfg.hiddenCategories],
  );

  const existingBioIds = useMemo(
    () => new Set(skills.map((s) => s.bioSourceId).filter(Boolean)),
    [skills],
  );

  const patchSkillsConfig = (patch: Partial<ResumeSkillsSectionConfig>) => {
    onUpdateSection((prev) => ({
      ...prev,
      skillsConfig: {
        ...(prev.skillsConfig ?? {}),
        ...patch,
      },
    }));
  };

  const ensureCategoryInOrder = (
    currentOrder: string[] | undefined,
    catName: string,
  ): string[] => {
    const clean = catName.trim() || "General";
    const base =
      currentOrder && currentOrder.length > 0
        ? [...currentOrder]
        : [...categoryNames];
    if (!base.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      base.push(clean);
    }
    return base;
  };

  const skillTrackLabelMap = useMemo(() => {
    const map = new Map<string, string>();
    const tracks =
      bioSkillTracks && bioSkillTracks.length > 0
        ? bioSkillTracks
        : DEFAULT_SKILL_TRACKS;
    for (const tr of tracks) map.set(tr.id, tr.label);
    return map;
  }, [bioSkillTracks]);

  const getBioSuggestions = (query: string) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return allBioSkills
      .filter(({ token, group }) => {
        if (existingBioIds.has(token.id)) return false;
        const trackLabel = group.trackId
          ? skillTrackLabelMap.get(group.trackId) ?? ""
          : "";
        return (
          token.name.toLowerCase().includes(q) ||
          group.category.toLowerCase().includes(q) ||
          trackLabel.toLowerCase().includes(q)
        );
      })
      .slice(0, 8);
  };

  const addSkillTokensToCategory = (rawText: string, targetCategory: string) => {
    const cleanCat = targetCategory.trim() || "General";
    const parts = rawText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    onUpdateSection((prev) => {
      const prevSkills = prev.items as ResumeSkillItem[];
      const existingNames = new Set(
        prevSkills.map((s) => s.name.trim().toLowerCase()),
      );
      const added: ResumeSkillItem[] = [];
      for (const name of parts) {
        // Match exact Bio suggestion if unslotted
        const bioMatch = allBioSkills.find(
          ({ token }) =>
            !existingBioIds.has(token.id) &&
            token.name.trim().toLowerCase() === name.toLowerCase(),
        );
        if (bioMatch) {
          const slotted = slotSkillFromBio(bioMatch.token, bioMatch.group, false);
          slotted.category = cleanCat;
          added.push(slotted);
          existingNames.add(name.toLowerCase());
        } else if (!existingNames.has(name.toLowerCase())) {
          added.push({
            id: dossierUid("rit"),
            linkWithBio: false,
            name,
            category: cleanCat,
            level: 4,
          });
          existingNames.add(name.toLowerCase());
        }
      }
      if (added.length === 0) return prev;
      return {
        ...prev,
        skillsConfig: {
          ...(prev.skillsConfig ?? {}),
          categoryOrder: ensureCategoryInOrder(
            prev.skillsConfig?.categoryOrder,
            cleanCat,
          ),
        },
        items: [...prev.items, ...added],
      };
    });
  };

  const slotBioTokenIntoCategory = (
    token: BioSkillToken,
    group: BioSkillGroup,
    overrideCategory?: string,
  ) => {
    const targetCat = (overrideCategory || group.category || "General").trim();
    onUpdateSection((prev) => {
      const exists = (prev.items as ResumeSkillItem[]).some(
        (it) => it.bioSourceId === token.id,
      );
      if (exists) return prev;
      const slotted = slotSkillFromBio(token, group, false);
      slotted.category = targetCat;
      slotted.level = 4;
      return {
        ...prev,
        skillsConfig: {
          ...(prev.skillsConfig ?? {}),
          categoryOrder: ensureCategoryInOrder(
            prev.skillsConfig?.categoryOrder,
            targetCat,
          ),
        },
        items: [...prev.items, slotted],
      };
    });
  };

  const handleCreateCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCatInput.trim();
    if (!clean) return;
    if (categoryNames.some((c) => c.toLowerCase() === clean.toLowerCase())) {
      setNewCatInput("");
      setNewCatOpen(false);
      setCollapsedCats((p) => ({ ...p, [clean]: false }));
      return;
    }
    patchSkillsConfig({
      categoryOrder: [...categoryNames, clean],
    });
    setQuickTargetCat(clean);
    setNewCatInput("");
    setNewCatOpen(false);
  };

  const handleRenameCategory = (oldName: string, nextRaw: string) => {
    const cleanNext = nextRaw.trim();
    setEditingCatName(null);
    if (!cleanNext || cleanNext === oldName) return;

    onUpdateSection((prev) => {
      const prevOrder =
        prev.skillsConfig?.categoryOrder && prev.skillsConfig.categoryOrder.length > 0
          ? prev.skillsConfig.categoryOrder
          : categoryNames;
      const nextOrder: string[] = [];
      for (const c of prevOrder) {
        const mapped =
          c.toLowerCase() === oldName.toLowerCase() ? cleanNext : c;
        if (!nextOrder.some((x) => x.toLowerCase() === mapped.toLowerCase())) {
          nextOrder.push(mapped);
        }
      }
      const nextHidden = (prev.skillsConfig?.hiddenCategories ?? []).map((h) =>
        h.toLowerCase() === oldName.toLowerCase() ? cleanNext : h,
      );
      return {
        ...prev,
        skillsConfig: {
          ...(prev.skillsConfig ?? {}),
          categoryOrder: nextOrder,
          hiddenCategories: Array.from(new Set(nextHidden)),
        },
        items: prev.items.map((raw) => {
          const sk = raw as ResumeSkillItem;
          const cat = (sk.category || "General").trim() || "General";
          if (cat.toLowerCase() !== oldName.toLowerCase()) return raw;
          return { ...sk, category: cleanNext };
        }),
      };
    });
  };

  const handleToggleHideCategory = (catName: string) => {
    const lower = catName.trim().toLowerCase();
    const current = cfg.hiddenCategories ?? [];
    const isHidden = current.some((c) => c.trim().toLowerCase() === lower);
    const nextHidden = isHidden
      ? current.filter((c) => c.trim().toLowerCase() !== lower)
      : [...current, catName];
    patchSkillsConfig({ hiddenCategories: nextHidden });
  };

  const handleDeleteCategory = (catName: string) => {
    const lower = catName.trim().toLowerCase();
    setConfirmDeleteCat(null);
    if (
      selectedSkill &&
      ((selectedSkill.category || "General").trim() || "General").toLowerCase() ===
        lower
    ) {
      setSelectedSkillId(null);
    }
    onUpdateSection((prev) => ({
      ...prev,
      skillsConfig: {
        ...(prev.skillsConfig ?? {}),
        categoryOrder: (
          prev.skillsConfig?.categoryOrder ?? categoryNames
        ).filter((c) => c.trim().toLowerCase() !== lower),
        hiddenCategories: (prev.skillsConfig?.hiddenCategories ?? []).filter(
          (c) => c.trim().toLowerCase() !== lower,
        ),
      },
      items: prev.items.filter((raw) => {
        const sk = raw as ResumeSkillItem;
        const c = (sk.category || "General").trim() || "General";
        return c.toLowerCase() !== lower;
      }),
    }));
  };

  const handleSortCategorySkillsAZ = (catName: string) => {
    const lower = catName.trim().toLowerCase();
    onUpdateSection((prev) => {
      const sortedCatItems = (prev.items as ResumeSkillItem[])
        .filter(
          (s) =>
            ((s.category || "General").trim() || "General").toLowerCase() ===
            lower,
        )
        .sort((a, b) => a.name.localeCompare(b.name));
      let idx = 0;
      return {
        ...prev,
        items: prev.items.map((raw) => {
          const sk = raw as ResumeSkillItem;
          const c = ((sk.category || "General").trim() || "General").toLowerCase();
          if (c !== lower) return raw;
          return sortedCatItems[idx++];
        }),
      };
    });
  };

  const handleGlobalSort = (mode: string) => {
    if (!mode) return;
    if (mode === "cats-az") {
      const sortedCats = [...categoryNames].sort((a, b) => a.localeCompare(b));
      patchSkillsConfig({ categoryOrder: sortedCats });
      return;
    }
    if (mode === "skills-az") {
      onUpdateSection((prev) => ({
        ...prev,
        items: [...(prev.items as ResumeSkillItem[])].sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      }));
      return;
    }
    if (mode === "proficiency-desc") {
      onUpdateSection((prev) => ({
        ...prev,
        items: [...(prev.items as ResumeSkillItem[])].sort(
          (a, b) => (b.level ?? 4) - (a.level ?? 4),
        ),
      }));
    }
  };

  const allCollapsed =
    categoryNames.length > 0 &&
    categoryNames.every((name) => Boolean(collapsedCats[name]));

  const toggleCollapseAll = () => {
    const nextState: Record<string, boolean> = {};
    for (const name of categoryNames) {
      nextState[name] = !allCollapsed;
    }
    setCollapsedCats(nextState);
  };

  const activeLayout: ResumeSkillsLayout =
    cfg.layout ?? display.skillsLayout ?? "comma";
  const hasDisplayOverrides = Boolean(
    cfg.layout ||
      cfg.separator ||
      cfg.showCategoryHeadings !== undefined ||
      cfg.showProficiency !== undefined ||
      cfg.columns !== undefined ||
      cfg.categoryStyle ||
      cfg.chipStyle,
  );

  const quickSuggestions = useMemo(
    () => getBioSuggestions(quickInput),
    [quickInput, allBioSkills, existingBioIds],
  );

  const effectiveShowHeadings =
    cfg.showCategoryHeadings ?? categoryBuckets.length > 1;
  const effectiveShowProficiency = cfg.showProficiency ?? false;

  return (
    <div className="space-y-3">
      {/* Top Quick-Add & Toolbar Container */}
      <div
        className="rounded-lg border p-3 space-y-2.5"
        style={{
          backgroundColor: "var(--bg-surface)",
          borderColor: "var(--border-subtle)",
        }}
      >
        {/* Quick-Add Skill with Bio Autocomplete + Target Category */}
        <div className="relative">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!quickInput.trim()) return;
              addSkillTokensToCategory(
                quickInput,
                quickTargetCat || categoryNames[0] || "General",
              );
              setQuickInput("");
            }}
            className="flex flex-wrap sm:flex-nowrap items-center gap-1.5"
          >
            <input
              type="text"
              value={quickInput}
              onChange={(e) => setQuickInput(e.target.value)}
              placeholder="Add skills (comma-separated or live Bio suggestions)..."
              className="flex-1 min-w-[160px] h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            />
            <select
              value={quickTargetCat}
              onChange={(e) => setQuickTargetCat(e.target.value)}
              className="h-8 px-2 rounded-lg border text-xs bg-transparent focus:outline-none max-w-[130px] cursor-pointer"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
              title="Target category"
            >
              {(categoryNames.length > 0 ? categoryNames : ["General"]).map(
                (c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ),
              )}
            </select>
            <button
              type="submit"
              className="h-8 px-3 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Add
            </button>
          </form>

          {quickSuggestions.length > 0 && (
            <div
              className="absolute left-0 right-0 top-full mt-1 z-30 rounded-lg border p-1 space-y-0.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                boxShadow: "var(--shadow-popover)",
              }}
            >
              <div
                className="px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider"
                style={{ color: "var(--text-muted)" }}
              >
                From Bio
              </div>
              {quickSuggestions.map(({ token, group }) => {
                const trackLabel = group.trackId
                  ? skillTrackLabelMap.get(group.trackId)
                  : undefined;
                return (
                  <button
                    key={token.id}
                    type="button"
                    onClick={() => {
                      slotBioTokenIntoCategory(token, group);
                      setQuickInput("");
                    }}
                    className="w-full text-left px-2 py-1.5 rounded text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="font-medium truncate">{token.name}</span>
                    <span
                      className="text-[11px] truncate shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {trackLabel ? `${trackLabel} · ` : ""}
                      {group.category}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Action Strip */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={(e) => onOpenSlotBio(e.currentTarget)}
              className="h-7 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--accent-soft)",
                color: "var(--accent)",
              }}
              title="Browse and slot Bio skill tracks or categories"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Slot Bio</span>
            </button>

            <DossierToolbarBtn
              size="sm"
              onClick={() => setLevelUpImportOpen(true)}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Import Level-Up</span>
            </DossierToolbarBtn>

            <DossierToolbarBtn
              size="sm"
              active={newCatOpen}
              onClick={() => setNewCatOpen((v) => !v)}
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>New Category</span>
            </DossierToolbarBtn>

            <label className="relative inline-flex items-center">
              <ArrowUpDown
                className="w-3 h-3 absolute left-2 pointer-events-none"
                style={{ color: "var(--text-muted)" }}
              />
              <select
                value=""
                onChange={(e) => handleGlobalSort(e.target.value)}
                className="h-7 pl-6 pr-2 rounded-lg border text-xs font-medium bg-transparent focus:outline-none cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
                aria-label="Sort categories or skills"
              >
                <option value="" disabled>
                  Sort...
                </option>
                <option value="cats-az">Categories A–Z</option>
                <option value="skills-az">Skills A–Z</option>
                <option value="proficiency-desc">Proficiency High→Low</option>
              </select>
            </label>

            {categoryNames.length > 1 && (
              <DossierToolbarBtn size="sm" onClick={toggleCollapseAll}>
                {allCollapsed ? (
                  <ChevronRight className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
                <span>{allCollapsed ? "Expand All" : "Collapse All"}</span>
              </DossierToolbarBtn>
            )}
          </div>

          <DossierToolbarBtn
            size="sm"
            active={displayPanelOpen || hasDisplayOverrides}
            onClick={() => setDisplayPanelOpen((v) => !v)}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>
              Display{cfg.layout ? `: ${cfg.layout}` : ""}
            </span>
          </DossierToolbarBtn>
        </div>

        {/* Inline New Category Creator */}
        {newCatOpen && (
          <form
            onSubmit={handleCreateCategory}
            className="flex items-center gap-1.5 pt-1"
          >
            <input
              type="text"
              autoFocus
              value={newCatInput}
              onChange={(e) => setNewCatInput(e.target.value)}
              placeholder="Category name (e.g. Cloud & DevOps)..."
              className="flex-1 h-7 px-2.5 rounded-md border text-xs bg-transparent focus:outline-none"
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--accent)",
              }}
            />
            <button
              type="submit"
              className="h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              Create
            </button>
            <button
              type="button"
              onClick={() => {
                setNewCatOpen(false);
                setNewCatInput("");
              }}
              className="h-7 px-2 rounded-md border text-xs cursor-pointer"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              Cancel
            </button>
          </form>
        )}

        {/* Section-Level Paper Display Overrides Drawer */}
        {displayPanelOpen && (
          <div
            className="pt-2.5 mt-1 border-t space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-[11px] font-semibold"
                style={{ color: "var(--text-secondary)" }}
              >
                Skills Paper Presentation
              </span>
              {hasDisplayOverrides && (
                <button
                  type="button"
                  onClick={() =>
                    patchSkillsConfig({
                      layout: undefined,
                      separator: undefined,
                      showCategoryHeadings: undefined,
                      showProficiency: undefined,
                      columns: undefined,
                      categoryStyle: undefined,
                      chipStyle: undefined,
                    })
                  }
                  className="text-[11px] font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset overrides</span>
                </button>
              )}
            </div>

            {/* Layout Switcher */}
            <div className="space-y-1">
              <div
                className="text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                Layout
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-1">
                {(
                  [
                    { id: "inherit", label: "Auto" },
                    { id: "comma", label: "Comma" },
                    { id: "chips", label: "Chips" },
                    { id: "table", label: "Table" },
                    { id: "bars", label: "Bars" },
                    { id: "grid", label: "Grid" },
                  ] as const
                ).map((opt) => {
                  const selected =
                    opt.id === "inherit"
                      ? !cfg.layout
                      : cfg.layout === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        patchSkillsConfig({
                          layout:
                            opt.id === "inherit"
                              ? undefined
                              : (opt.id as ResumeSkillsLayout),
                        })
                      }
                      className="h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap"
                      style={{
                        backgroundColor: selected
                          ? "var(--accent-soft)"
                          : "var(--bg-canvas)",
                        borderColor: selected
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                        color: selected
                          ? "var(--accent)"
                          : "var(--text-secondary)",
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {/* Separator Style (when Comma or Table) */}
              {(activeLayout === "comma" || activeLayout === "table") && (
                <div className="space-y-1">
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Separator
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: "comma", label: ", Comma" },
                        { id: "dot", label: "· Dot" },
                        { id: "pipe", label: "| Pipe" },
                        { id: "slash", label: "/ Slash" },
                      ] as const
                    ).map((opt) => {
                      const active = (cfg.separator ?? "comma") === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            patchSkillsConfig({
                              separator: opt.id as ResumeSkillSeparator,
                            })
                          }
                          className="h-7 px-1.5 rounded-md border text-[11px] font-medium cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-canvas)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Columns (when Grid or Bars) */}
              {(activeLayout === "grid" || activeLayout === "bars") && (
                <div className="space-y-1">
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Grid Columns
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    {([2, 3] as const).map((cols) => {
                      const active = (cfg.columns ?? 2) === cols;
                      return (
                        <button
                          key={cols}
                          type="button"
                          onClick={() => patchSkillsConfig({ columns: cols })}
                          className="h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer tabular-nums"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-canvas)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {cols} Columns
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Chip Style (when Chips) */}
              {activeLayout === "chips" && (
                <div className="space-y-1">
                  <div
                    className="text-[11px]"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Chip Style
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: "subtle", label: "Subtle" },
                        { id: "outline", label: "Outline" },
                        { id: "solid", label: "Tinted" },
                      ] as const
                    ).map((opt) => {
                      const active = (cfg.chipStyle ?? "subtle") === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            patchSkillsConfig({
                              chipStyle: opt.id as ResumeSkillChipStyle,
                            })
                          }
                          className="h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-canvas)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Category Label Style */}
              <div className="space-y-1">
                <div
                  className="text-[11px]"
                  style={{ color: "var(--text-muted)" }}
                >
                  Category Label Style
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: "bold", label: "Bold" },
                      { id: "uppercase", label: "Caps" },
                      { id: "accent", label: "Accent" },
                    ] as const
                  ).map((opt) => {
                    const active = (cfg.categoryStyle ?? "bold") === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          patchSkillsConfig({
                            categoryStyle: opt.id as ResumeSkillCategoryStyle,
                          })
                        }
                        className="h-7 px-2 rounded-md border text-[11px] font-medium cursor-pointer"
                        style={{
                          backgroundColor: active
                            ? "var(--accent-soft)"
                            : "var(--bg-canvas)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: active
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Category Headings & Proficiency Visibility Toggles */}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() =>
                  patchSkillsConfig({
                    showCategoryHeadings: !effectiveShowHeadings,
                  })
                }
                className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: effectiveShowHeadings
                    ? "var(--accent-soft)"
                    : "var(--bg-canvas)",
                  borderColor: effectiveShowHeadings
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: effectiveShowHeadings
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                {effectiveShowHeadings ? (
                  <Eye className="w-3 h-3" />
                ) : (
                  <EyeOff className="w-3 h-3" />
                )}
                <span>
                  Category Headings: {effectiveShowHeadings ? "On" : "Off"}
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  patchSkillsConfig({
                    showProficiency: !effectiveShowProficiency,
                  })
                }
                className="h-7 px-2.5 rounded-md border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: effectiveShowProficiency
                    ? "var(--accent-soft)"
                    : "var(--bg-canvas)",
                  borderColor: effectiveShowProficiency
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: effectiveShowProficiency
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                {effectiveShowProficiency ? (
                  <Check className="w-3 h-3" />
                ) : (
                  <SlidersHorizontal className="w-3 h-3" />
                )}
                <span>
                  Proficiency Indicators:{" "}
                  {effectiveShowProficiency ? "On" : "Off"}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Empty State */}
      {categoryBuckets.length === 0 && (
        <div
          className="py-8 px-4 text-center text-xs rounded-lg border border-dashed space-y-2.5"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          <div>
            No skill categories yet — create a category or pull grouped skills
            from Bio.
          </div>
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={(e) => onOpenSlotBio(e.currentTarget)}
              className="h-7 px-3 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Slot Bio</span>
            </button>
            <DossierToolbarBtn
              size="sm"
              onClick={() => setLevelUpImportOpen(true)}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Import Level-Up</span>
            </DossierToolbarBtn>
            <DossierToolbarBtn size="sm" onClick={() => setNewCatOpen(true)}>
              <FolderPlus className="w-3.5 h-3.5" />
              <span>New Category</span>
            </DossierToolbarBtn>
          </div>
        </div>
      )}

      {/* Grouped Category Cards */}
      <div
        ref={(el) => dnd.registerContainerRef(`skillcat:${sec.id}`, el)}
        className="space-y-2.5"
      >
        {categoryBuckets.map((bucket) => {
          const catName = bucket.name;
          const catId = encodeURIComponent(catName);
          const catContainerId = `skillcat:${sec.id}`;
          const chipContainerId = `skill:${sec.id}:${catId}`;

          const isHiddenCat = hiddenCatSet.has(catName.toLowerCase());
          const isCollapsed = Boolean(collapsedCats[catName]);
          const isEditingTitle = editingCatName === catName;
          const isConfirmingDelete = confirmDeleteCat === catName;

          const catInsertPos = dnd.getItemInsertionPosition(
            catContainerId,
            catId,
          );
          const isDraggingCat =
            dnd.activeDrag?.item.kind === "skillcat" &&
            dnd.activeDrag.item.id === catId;

          const isSkillDropActive =
            dnd.activeDrag?.item.kind === "skill" &&
            dnd.isContainerDropActive(chipContainerId);

          const catDragMeta: DossierDragItemMeta = {
            id: catId,
            containerId: catContainerId,
            kind: "skillcat",
            label: catName,
          };

          const visibleCount = bucket.items.filter((i) => !i.hidden).length;
          const catInputVal = catInputs[catName] ?? "";
          const catSuggestions = getBioSuggestions(catInputVal);
          const activeSelectedInThisCat =
            selectedSkill &&
            ((selectedSkill.category || "General").trim() || "General").toLowerCase() ===
              catName.toLowerCase()
              ? selectedSkill
              : null;

          return (
            <div key={catName} className="relative space-y-1">
              <DossierInsertionLine position={catInsertPos} />

              <article
                ref={(el) => {
                  dnd.registerItemRef(catContainerId, catId, el);
                  dnd.registerContainerRef(chipContainerId, el);
                }}
                {...dnd.getCardTouchProps(catDragMeta)}
                className="rounded-lg border overflow-hidden transition-colors"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: isSkillDropActive
                    ? "var(--accent)"
                    : activeSelectedInThisCat
                      ? "var(--border-strong)"
                      : "var(--border-subtle)",
                  opacity: isDraggingCat ? 0.45 : isHiddenCat ? 0.62 : 1,
                }}
              >
                {/* Category Card Header */}
                <div
                  className="px-3 py-2 flex items-center justify-between gap-2"
                  style={{ backgroundColor: "var(--bg-surface-subtle)" }}
                >
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    <span
                      {...dnd.getGripProps(catDragMeta)}
                      onClick={(e) => e.stopPropagation()}
                      className="shrink-0 cursor-grab opacity-45 hover:opacity-100 touch-none"
                      style={{ color: "var(--text-muted)" }}
                      title="Drag category to reorder"
                    >
                      <GripVertical className="w-3.5 h-3.5" />
                    </span>

                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedCats((p) => ({
                          ...p,
                          [catName]: !isCollapsed,
                        }))
                      }
                      className="p-0.5 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                      style={{ color: "var(--text-muted)" }}
                      aria-label={
                        isCollapsed ? `Expand ${catName}` : `Collapse ${catName}`
                      }
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {isEditingTitle ? (
                      <input
                        type="text"
                        autoFocus
                        value={editingCatDraft}
                        onChange={(e) => setEditingCatDraft(e.target.value)}
                        onBlur={() =>
                          handleRenameCategory(catName, editingCatDraft)
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleRenameCategory(catName, editingCatDraft);
                          } else if (e.key === "Escape") {
                            setEditingCatName(null);
                          }
                        }}
                        className="h-6 px-1.5 rounded border text-xs font-semibold bg-transparent focus:outline-none min-w-[100px] flex-1 max-w-[200px]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--accent)",
                        }}
                      />
                    ) : (
                      <button
                        type="button"
                        onDoubleClick={() => {
                          setEditingCatName(catName);
                          setEditingCatDraft(catName);
                        }}
                        onClick={() =>
                          setCollapsedCats((p) => ({
                            ...p,
                            [catName]: !isCollapsed,
                          }))
                        }
                        className="text-xs font-semibold truncate text-left cursor-pointer hover:underline"
                        style={{ color: "var(--text-primary)" }}
                        title="Double-click to rename category"
                      >
                        {catName}
                      </button>
                    )}

                    {!isEditingTitle && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCatName(catName);
                          setEditingCatDraft(catName);
                        }}
                        className="p-0.5 rounded cursor-pointer opacity-50 hover:opacity-100 shrink-0"
                        style={{ color: "var(--text-muted)" }}
                        title="Rename category"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}

                    <span
                      className="text-[11px] tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {visibleCount}/{bucket.items.length}
                    </span>

                    {isHiddenCat && (
                      <span
                        className="text-[11px] font-medium shrink-0"
                        style={{ color: "var(--danger)" }}
                      >
                        · Hidden
                      </span>
                    )}
                  </div>

                  {/* Category Header Actions */}
                  <div className="flex items-center gap-0.5 shrink-0">
                    {bucket.items.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onSyncCategoryToBio(catName)}
                        className="h-6 px-1.5 rounded text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap"
                        style={{ color: "var(--text-secondary)" }}
                        title="Save or sync this category and its skills to Bio"
                      >
                        <Link2 className="w-3 h-3" />
                        <span className="hidden sm:inline">Sync Bio</span>
                      </button>
                    )}

                    {bucket.items.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleSortCategorySkillsAZ(catName)}
                        className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{ color: "var(--text-muted)" }}
                        title="Sort skills A–Z"
                      >
                        <ArrowDownAZ className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleHideCategory(catName)}
                      className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        color: isHiddenCat
                          ? "var(--danger)"
                          : "var(--text-muted)",
                      }}
                      title={
                        isHiddenCat
                          ? "Show category on resume"
                          : "Hide entire category from resume"
                      }
                    >
                      {isHiddenCat ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1 ml-0.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteCategory(catName)}
                          className="h-6 px-2 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: "var(--danger)",
                            color: "#fff",
                          }}
                        >
                          Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteCat(null)}
                          className="h-6 px-1.5 rounded border text-[11px] cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-muted)",
                          }}
                        >
                          No
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          if (bucket.items.length === 0) {
                            handleDeleteCategory(catName);
                          } else {
                            setConfirmDeleteCat(catName);
                          }
                        }}
                        className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{ color: "var(--text-muted)" }}
                        title="Delete category"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {/* Category Card Body */}
                {!isCollapsed && (
                  <div
                    className="p-3 border-t space-y-2.5"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {bucket.items.length === 0 ? (
                      <div
                        className="py-3 px-2 rounded-md border border-dashed text-center text-[11px]"
                        style={{
                          borderColor: isSkillDropActive
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        Drag skills here or type below to add into {catName}
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {bucket.items.map((sk) => {
                          const selected = selectedSkillId === sk.id;
                          const chipInsertPos = dnd.getItemInsertionPosition(
                            chipContainerId,
                            sk.id,
                          );
                          const isDraggingChip =
                            dnd.activeDrag?.item.kind === "skill" &&
                            dnd.activeDrag.item.id === sk.id;
                          const chipMeta: DossierDragItemMeta = {
                            id: sk.id,
                            containerId: chipContainerId,
                            kind: "skill",
                            label: sk.name,
                          };

                          return (
                            <div
                              key={sk.id}
                              ref={(el) =>
                                dnd.registerItemRef(chipContainerId, sk.id, el)
                              }
                              {...dnd.getCardTouchProps(chipMeta)}
                              className="relative inline-flex items-center gap-1 pl-1.5 pr-1 py-1 rounded-md border text-xs transition-colors"
                              style={{
                                backgroundColor: selected
                                  ? "var(--accent-soft)"
                                  : "var(--bg-canvas)",
                                borderColor: selected
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                opacity: isDraggingChip
                                  ? 0.4
                                  : sk.hidden
                                    ? 0.45
                                    : 1,
                              }}
                            >
                              <DossierInsertionLine
                                position={chipInsertPos}
                                orientation="vertical"
                              />
                              <span
                                {...dnd.getGripProps(chipMeta)}
                                onClick={(e) => e.stopPropagation()}
                                className="shrink-0 cursor-grab opacity-40 hover:opacity-100 touch-none"
                                style={{ color: "var(--text-muted)" }}
                                title="Drag skill to reorder or move category"
                              >
                                <GripVertical className="w-3 h-3" />
                              </span>

                              <button
                                type="button"
                                onClick={() => {
                                  setInspectorNewCatMode(false);
                                  setInspectorNewCatDraft("");
                                  setSelectedSkillId((cur) =>
                                    cur === sk.id ? null : sk.id,
                                  );
                                }}
                                className="cursor-pointer font-medium inline-flex items-center gap-1.5 px-0.5"
                                style={{
                                  color: selected
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                                }}
                              >
                                <span>{sk.name}</span>
                                {effectiveShowProficiency && (
                                  <span
                                    className="text-[10px] tabular-nums"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {sk.level ?? 4}/5
                                  </span>
                                )}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateSkillItem(sk.id, (prev) => ({
                                    ...prev,
                                    hidden: !prev.hidden,
                                  }))
                                }
                                className="p-0.5 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                                style={{
                                  color: sk.hidden
                                    ? "var(--danger)"
                                    : "var(--text-muted)",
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
                                onClick={() => {
                                  if (selectedSkillId === sk.id) {
                                    setSelectedSkillId(null);
                                  }
                                  onUpdateSection((prev) => ({
                                    ...prev,
                                    items: prev.items.filter(
                                      (it) => it.id !== sk.id,
                                    ),
                                  }));
                                }}
                                className="p-0.5 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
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

                    {/* Per-Category Inline Add Input with Live Bio Autocomplete */}
                    <div className="relative">
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!catInputVal.trim()) return;
                          addSkillTokensToCategory(catInputVal, catName);
                          setCatInputs((p) => ({ ...p, [catName]: "" }));
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          type="text"
                          value={catInputVal}
                          onChange={(e) =>
                            setCatInputs((p) => ({
                              ...p,
                              [catName]: e.target.value,
                            }))
                          }
                          placeholder={`Add to ${catName} (or search Bio)...`}
                          className="flex-1 h-7 px-2.5 rounded-md border text-xs bg-transparent focus:outline-none"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                        <button
                          type="submit"
                          className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)] whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add</span>
                        </button>
                      </form>

                      {catSuggestions.length > 0 && (
                        <div
                          className="absolute left-0 right-0 top-full mt-1 z-30 rounded-lg border p-1 space-y-0.5"
                          style={{
                            backgroundColor: "var(--bg-elevated)",
                            borderColor: "var(--border-strong)",
                            boxShadow: "var(--shadow-popover)",
                          }}
                        >
                          {catSuggestions.map(({ token, group }) => {
                            const trackLabel = group.trackId
                              ? skillTrackLabelMap.get(group.trackId)
                              : undefined;
                            return (
                              <button
                                key={token.id}
                                type="button"
                                onClick={() => {
                                  slotBioTokenIntoCategory(token, group, catName);
                                  setCatInputs((p) => ({ ...p, [catName]: "" }));
                                }}
                                className="w-full text-left px-2 py-1 rounded text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              >
                                <span className="font-medium truncate">
                                  {token.name}
                                </span>
                                <span
                                  className="text-[11px] truncate shrink-0"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {trackLabel ? `${trackLabel} · ` : "Bio · "}
                                  {group.category}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>

              {/* Compact Inspector Drawer directly below the active category */}
              {activeSelectedInThisCat && (
                <div
                  className="rounded-lg border p-3 space-y-2.5"
                  style={{
                    backgroundColor: "var(--bg-canvas)",
                    borderColor: "var(--border-strong)",
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="text-[11px] font-semibold uppercase tracking-wider shrink-0"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Edit Skill
                      </span>
                      <span
                        className="text-xs font-semibold truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {activeSelectedInThisCat.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <BioSyncStatusChip
                        hasBioSource={Boolean(
                          activeSelectedInThisCat.bioSourceId,
                        )}
                        linked={Boolean(activeSelectedInThisCat.linkWithBio)}
                        onToggleLink={() =>
                          onToggleLinkSkill(activeSelectedInThisCat)
                        }
                        onSaveToBio={() =>
                          onSaveSkillToBio(activeSelectedInThisCat)
                        }
                      />
                      <button
                        type="button"
                        onClick={() => setSelectedSkillId(null)}
                        className="p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{ color: "var(--text-muted)" }}
                        aria-label="Close skill inspector"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <label className="space-y-1">
                      <span
                        className="block text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Skill Name
                      </span>
                      <input
                        type="text"
                        value={activeSelectedInThisCat.name}
                        onChange={(e) =>
                          onUpdateSkillItem(
                            activeSelectedInThisCat.id,
                            (prev) => ({
                              ...prev,
                              name: e.target.value,
                            }),
                          )
                        }
                        className="w-full h-7 px-2 rounded-md border text-xs bg-transparent focus:outline-none"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                        }}
                      />
                    </label>

                    <div className="space-y-1">
                      <span
                        className="block text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Category
                      </span>
                      {inspectorNewCatMode ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const nextCat = inspectorNewCatDraft.trim();
                            if (!nextCat) return;
                            onUpdateSection((prev) => ({
                              ...prev,
                              skillsConfig: {
                                ...(prev.skillsConfig ?? {}),
                                categoryOrder: ensureCategoryInOrder(
                                  prev.skillsConfig?.categoryOrder,
                                  nextCat,
                                ),
                              },
                              items: prev.items.map((raw) =>
                                raw.id === activeSelectedInThisCat.id
                                  ? ({ ...raw, category: nextCat } as ResumeSkillItem)
                                  : raw,
                              ),
                            }));
                            setInspectorNewCatMode(false);
                            setInspectorNewCatDraft("");
                          }}
                          className="flex items-center gap-1"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={inspectorNewCatDraft}
                            onChange={(e) =>
                              setInspectorNewCatDraft(e.target.value)
                            }
                            placeholder="New category..."
                            className="flex-1 h-7 px-2 rounded-md border text-xs bg-transparent focus:outline-none"
                            style={{
                              backgroundColor: "var(--bg-surface)",
                              borderColor: "var(--accent)",
                            }}
                          />
                          <button
                            type="submit"
                            className="h-7 px-2 rounded-md text-[11px] font-medium cursor-pointer"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            Move
                          </button>
                          <button
                            type="button"
                            onClick={() => setInspectorNewCatMode(false)}
                            className="h-7 px-1.5 rounded-md border text-[11px] cursor-pointer"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            ×
                          </button>
                        </form>
                      ) : (
                        <select
                          value={catName}
                          onChange={(e) => {
                            if (e.target.value === "__new__") {
                              setInspectorNewCatMode(true);
                              setInspectorNewCatDraft("");
                              return;
                            }
                            const nextCat = e.target.value;
                            onUpdateSkillItem(
                              activeSelectedInThisCat.id,
                              (prev) => ({
                                ...prev,
                                category: nextCat,
                              }),
                            );
                          }}
                          className="w-full h-7 px-2 rounded-md border text-xs bg-transparent focus:outline-none cursor-pointer"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          {categoryNames.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                          <option value="__new__">+ New category...</option>
                        </select>
                      )}
                    </div>
                  </div>

                  {/* Proficiency Level + Quick Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <div className="flex items-center gap-1.5">
                      <span
                        className="text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        Level:
                      </span>
                      <div className="inline-flex items-center gap-1">
                        {([1, 2, 3, 4, 5] as const).map((lv) => {
                          const active =
                            (activeSelectedInThisCat.level ?? 4) === lv;
                          return (
                            <button
                              key={lv}
                              type="button"
                              onClick={() =>
                                onUpdateSkillItem(
                                  activeSelectedInThisCat.id,
                                  (prev) => ({
                                    ...prev,
                                    level: lv,
                                  }),
                                )
                              }
                              className="w-6 h-6 rounded border text-[11px] font-medium tabular-nums cursor-pointer transition-colors"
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
                              title={PROFICIENCY_LABELS[lv]}
                            >
                              {lv}
                            </button>
                          );
                        })}
                      </div>
                      <span
                        className="text-[11px]"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {
                          PROFICIENCY_LABELS[
                            activeSelectedInThisCat.level ?? 4
                          ]
                        }
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSkillItem(
                            activeSelectedInThisCat.id,
                            (prev) => ({
                              ...prev,
                              hidden: !prev.hidden,
                            }),
                          )
                        }
                        className="h-6 px-2 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: activeSelectedInThisCat.hidden
                            ? "var(--danger)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {activeSelectedInThisCat.hidden ? (
                          <EyeOff className="w-3 h-3" />
                        ) : (
                          <Eye className="w-3 h-3" />
                        )}
                        <span>
                          {activeSelectedInThisCat.hidden ? "Hidden" : "Visible"}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const idToRemove = activeSelectedInThisCat.id;
                          setSelectedSkillId(null);
                          onUpdateSection((prev) => ({
                            ...prev,
                            items: prev.items.filter(
                              (it) => it.id !== idToRemove,
                            ),
                          }));
                        }}
                        className="h-6 px-2 rounded border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          color: "var(--danger)",
                        }}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {levelUpImportOpen && (
        <LevelUpSkillsImportModal
          existingSkillNames={skills.map((s) => s.name)}
          onClose={() => setLevelUpImportOpen(false)}
          onImport={({ items, categoryOrderToAdd }) => {
            onUpdateSection((prev) => {
              const prevOrder =
                prev.skillsConfig?.categoryOrder &&
                prev.skillsConfig.categoryOrder.length > 0
                  ? [...prev.skillsConfig.categoryOrder]
                  : [...categoryNames];
              const seen = new Set(prevOrder.map((c) => c.trim().toLowerCase()));
              for (const cat of categoryOrderToAdd) {
                const lower = cat.trim().toLowerCase();
                if (!seen.has(lower)) {
                  seen.add(lower);
                  prevOrder.push(cat);
                }
              }
              return {
                ...prev,
                items: [...prev.items, ...items],
                skillsConfig: {
                  ...prev.skillsConfig,
                  categoryOrder: prevOrder,
                },
              };
            });
            setLevelUpImportOpen(false);
          }}
        />
      )}
    </div>
  );
};
