import React, { useMemo, useState } from "react";
import { Check, TrendingUp, X } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import {
  LEVEL_UP_FAMILIES,
  SKILL_LEVEL_LABELS,
  type LevelUpFamily,
  type LevelUpSkillNode,
} from "../../types/levelUp";
import {
  getSkillProficiencyForDossier,
} from "../../lib/levelUpUtils";
import { dossierUid } from "../../lib/dossierUtils";
import type { ResumeSkillItem } from "../../types/dossier";

interface LevelUpSkillsImportModalProps {
  existingSkillNames: string[];
  onClose: () => void;
  onImport: (payload: {
    items: ResumeSkillItem[];
    categoryOrderToAdd: string[];
    rolesToNote: string[];
    selectedNodes?: LevelUpSkillNode[];
  }) => void;
}

export const LevelUpSkillsImportModal: React.FC<LevelUpSkillsImportModalProps> = ({
  existingSkillNames,
  onClose,
  onImport,
}) => {
  const { workspace } = useWorkspace();
  const allSkills = workspace.levelUpSkills ?? [];
  const [selectedFamilyFilter, setSelectedFamilyFilter] = useState<"all" | LevelUpFamily>("all");
  const [includeFamilyPrefix, setIncludeFamilyPrefix] = useState(false);

  const existingLower = useMemo(
    () => new Set(existingSkillNames.map((n) => n.trim().toLowerCase())),
    [existingSkillNames],
  );

  const grouped = useMemo(() => {
    const families =
      selectedFamilyFilter === "all"
        ? [...LEVEL_UP_FAMILIES]
        : [selectedFamilyFilter];
    return families
      .map((family) => {
        const famSkills = allSkills.filter((s) => s.family === family);
        const byDomain = new Map<string, LevelUpSkillNode[]>();
        for (const s of famSkills) {
          if (!byDomain.has(s.domain)) byDomain.set(s.domain, []);
          byDomain.get(s.domain)!.push(s);
        }
        return {
          family,
          skills: famSkills,
          domains: Array.from(byDomain.entries()).map(([domain, items]) => ({
            domain,
            items,
          })),
        };
      })
      .filter((g) => g.skills.length > 0);
  }, [allSkills, selectedFamilyFilter]);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () =>
      new Set(
        allSkills
          .filter((s) => !existingLower.has(s.name.trim().toLowerCase()))
          .map((s) => s.id),
      ),
  );

  const toggleSkill = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleDomain = (items: LevelUpSkillNode[]) => {
    const allIn = items.every((i) => selectedIds.has(i.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const i of items) {
        if (allIn) next.delete(i.id);
        else next.add(i.id);
      }
      return next;
    });
  };

  const toggleFamily = (items: LevelUpSkillNode[]) => {
    const allIn = items.every((i) => selectedIds.has(i.id));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const i of items) {
        if (allIn) next.delete(i.id);
        else next.add(i.id);
      }
      return next;
    });
  };

  const handleConfirm = () => {
    const chosen = allSkills.filter((s) => selectedIds.has(s.id));
    if (chosen.length === 0) return;

    const categoryOrderToAdd: string[] = [];
    const seenCats = new Set<string>();
    const rolesToNote = Array.from(new Set(chosen.map((s) => s.family)));

    const items: ResumeSkillItem[] = chosen
      .filter((s) => !existingLower.has(s.name.trim().toLowerCase()))
      .map((sk) => {
        const category = includeFamilyPrefix
          ? `${sk.family} — ${sk.domain}`
          : sk.domain;
        const catLower = category.toLowerCase();
        if (!seenCats.has(catLower)) {
          seenCats.add(catLower);
          categoryOrderToAdd.push(category);
        }
        return {
          id: dossierUid("rit"),
          linkWithBio: false,
          name: sk.name,
          category,
          level: getSkillProficiencyForDossier(sk.level),
        };
      });

    onImport({
      items,
      categoryOrderToAdd,
      rolesToNote,
      selectedNodes: chosen.filter(
        (s) => !existingLower.has(s.name.trim().toLowerCase()),
      ),
    });
  };

  const newSelectedCount = allSkills.filter(
    (s) => selectedIds.has(s.id) && !existingLower.has(s.name.trim().toLowerCase()),
  ).length;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[85vh] flex flex-col rounded-xl border overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3.5 border-b flex items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <TrendingUp className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>
                Import Skills from Level-Up
              </h2>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                Families act as roles, domains become skill groups, and skill nodes map proficiency automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className="px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
          style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}
        >
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setSelectedFamilyFilter("all")}
              className="h-6 px-2 rounded text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor:
                  selectedFamilyFilter === "all" ? "var(--accent-soft)" : "transparent",
                color:
                  selectedFamilyFilter === "all" ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              All Families
            </button>
            {LEVEL_UP_FAMILIES.map((fam) => (
              <button
                key={fam}
                type="button"
                onClick={() => setSelectedFamilyFilter(fam)}
                className="h-6 px-2 rounded text-[11px] font-medium cursor-pointer"
                style={{
                  backgroundColor:
                    selectedFamilyFilter === fam ? "var(--accent-soft)" : "transparent",
                  color:
                    selectedFamilyFilter === fam ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {fam}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 text-[11px] cursor-pointer" style={{ color: "var(--text-secondary)" }}>
            <input
              type="checkbox"
              checked={includeFamilyPrefix}
              onChange={(e) => setIncludeFamilyPrefix(e.target.checked)}
              className="accent-[var(--accent)]"
            />
            <span>Prefix role family on group</span>
          </label>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {grouped.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: "var(--text-muted)" }}>
              No Level-Up skills found. Add skills in the Level-Up Skill Tree first.
            </div>
          ) : (
            grouped.map((famGroup) => {
              const allFamSelected = famGroup.skills.every((s) =>
                selectedIds.has(s.id),
              );
              return (
                <div key={famGroup.family} className="space-y-2">
                  <button
                    type="button"
                    onClick={() => toggleFamily(famGroup.skills)}
                    className="w-full flex items-center justify-between pb-1 border-b text-left cursor-pointer"
                    style={{ borderColor: "var(--border-strong)" }}
                  >
                    <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                      {famGroup.family}
                    </span>
                    <span className="text-[11px]" style={{ color: "var(--accent)" }}>
                      {allFamSelected ? "Deselect role" : "Select role"}
                    </span>
                  </button>

                  {famGroup.domains.map((domGroup) => {
                    const allDomSelected = domGroup.items.every((s) =>
                      selectedIds.has(s.id),
                    );
                    return (
                      <div key={domGroup.domain} className="space-y-1 pl-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                            {domGroup.domain}
                          </span>
                          <button
                            type="button"
                            onClick={() => toggleDomain(domGroup.items)}
                            className="text-[10px] hover:underline cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {allDomSelected ? "Clear group" : "Select group"}
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {domGroup.items.map((sk) => {
                            const exists = existingLower.has(sk.name.trim().toLowerCase());
                            const checked = selectedIds.has(sk.id);
                            return (
                              <button
                                key={sk.id}
                                type="button"
                                disabled={exists}
                                onClick={() => toggleSkill(sk.id)}
                                className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-left text-xs cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                style={{
                                  borderColor: checked && !exists ? "var(--accent)" : "var(--border-subtle)",
                                  backgroundColor: checked && !exists ? "var(--accent-soft)" : "var(--bg-surface)",
                                }}
                              >
                                <div className="min-w-0">
                                  <div className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                                    {sk.name}
                                  </div>
                                  <div className="text-[10px]" style={{ color: "var(--text-muted)" }}>
                                    {exists
                                      ? "Already in resume"
                                      : `${SKILL_LEVEL_LABELS[sk.level]} → ${getSkillProficiencyForDossier(sk.level)}/5`}
                                  </div>
                                </div>
                                {!exists && checked && (
                                  <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>

        <div
          className="px-5 py-3 border-t flex items-center justify-between shrink-0"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <span className="text-xs tabular-nums" style={{ color: "var(--text-muted)" }}>
            {newSelectedCount} new {newSelectedCount === 1 ? "skill" : "skills"} selected
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={newSelectedCount === 0}
              onClick={handleConfirm}
              className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              Import Selected
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
