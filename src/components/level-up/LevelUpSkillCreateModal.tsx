import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  GitBranch,
  Plus,
  Repeat,
  Search,
  Trophy,
  X,
} from "lucide-react";
import type { Habit } from "../../types";
import {
  SKILL_LEVELS,
  SKILL_LEVEL_LABELS,
  SKILL_STATUS_LABELS,
  type LevelUpConfig,
  type LevelUpFamily,
  type LevelUpProofOfWork,
  type LevelUpResource,
  type LevelUpSkillLevel,
  type LevelUpSkillNode,
  type LevelUpSkillStatus,
} from "../../types/levelUp";
import { isRichHtmlEmpty, levelUpUid } from "../../lib/levelUpUtils";
import { TiptapEditor } from "../TiptapEditor";
import { SKILL_LEVEL_SHORT, SkillRankEmblem } from "./SkillRankEmblem";

interface CreateSkillFullModalProps {
  config: LevelUpConfig;
  families: LevelUpFamily[];
  allSkills: LevelUpSkillNode[];
  allResources: LevelUpResource[];
  habits: Habit[];
  defaultFamily?: LevelUpFamily;
  defaultDomain?: string;
  defaultLevel?: LevelUpSkillLevel;
  defaultStatus?: LevelUpSkillStatus;
  onClose: () => void;
  onCreate: (
    draft: Partial<LevelUpSkillNode> & { name: string },
    linkedResourceIds: string[],
    subSkillIds?: string[],
  ) => void;
}

export const CreateSkillFullModal: React.FC<CreateSkillFullModalProps> = ({
  config,
  families,
  allSkills,
  allResources,
  habits,
  defaultFamily,
  defaultDomain,
  defaultLevel,
  defaultStatus,
  onClose,
  onCreate,
}) => {
  const resolvedFamily: LevelUpFamily =
    defaultFamily && families.includes(defaultFamily)
      ? defaultFamily
      : families[0] ?? "AI & Technology";
  const resolvedDomains = config.domainsByFamily[resolvedFamily] ?? ["Foundations"];
  const resolvedDomain = defaultDomain || resolvedDomains[0] || "Foundations";
  const resolvedLevel: LevelUpSkillLevel = defaultLevel ?? "novice";

  const nameInputRef = useRef<HTMLInputElement>(null);
  const [name, setName] = useState("");
  const [family, setFamily] = useState<LevelUpFamily>(resolvedFamily);
  const [domain, setDomain] = useState<string>(resolvedDomain);
  const [level, setLevel] = useState<LevelUpSkillLevel>(resolvedLevel);
  const [status, setStatus] = useState<LevelUpSkillStatus>(defaultStatus ?? "leveling-up");
  const [notesHtml, setNotesHtml] = useState("");
  const [parentSkillId, setParentSkillId] = useState<string | null>(null);
  const [subSkillIds, setSubSkillIds] = useState<string[]>([]);
  const [linkedHabitIds, setLinkedHabitIds] = useState<string[]>([]);
  const [linkedResourceIds, setLinkedResourceIds] = useState<string[]>([]);
  const [proofOfWork, setProofOfWork] = useState<LevelUpProofOfWork[]>([]);

  const [proofTitle, setProofTitle] = useState("");
  const [proofUrl, setProofUrl] = useState("");
  const [parentSearch, setParentSearch] = useState("");
  const [subSkillSearch, setSubSkillSearch] = useState("");
  const [habitSearch, setHabitSearch] = useState("");
  const [resourceSearch, setResourceSearch] = useState("");
  const [showParentPicker, setShowParentPicker] = useState(false);
  const [showSubSkillPicker, setShowSubSkillPicker] = useState(false);
  const [showHabitPicker, setShowHabitPicker] = useState(false);
  const [showResourcePicker, setShowResourcePicker] = useState(false);
  const [editorKey, setEditorKey] = useState(0);
  const [addedCount, setAddedCount] = useState(0);

  const domains = config.domainsByFamily[family] ?? ["Foundations"];
  const levelIdx = SKILL_LEVELS.indexOf(level);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const handleFamilyChange = (next: LevelUpFamily) => {
    setFamily(next);
    const nextDomains = config.domainsByFamily[next] ?? ["General"];
    setDomain(nextDomains[0] ?? "General");
  };

  const resetForm = () => {
    setName("");
    setFamily(resolvedFamily);
    setDomain(resolvedDomain);
    setLevel(resolvedLevel);
    setStatus("leveling-up");
    setNotesHtml("");
    setParentSkillId(null);
    setSubSkillIds([]);
    setLinkedHabitIds([]);
    setLinkedResourceIds([]);
    setProofOfWork([]);
    setProofTitle("");
    setProofUrl("");
    setParentSearch("");
    setSubSkillSearch("");
    setEditorKey((k) => k + 1);
  };

  const addProof = () => {
    const clean = proofTitle.trim();
    if (!clean) return;
    setProofOfWork((prev) => [
      {
        id: levelUpUid("pow"),
        title: clean,
        url: proofUrl.trim() || undefined,
        completedAt: new Date().toISOString(),
      },
      ...prev,
    ]);
    setProofTitle("");
    setProofUrl("");
  };

  const toggleInList = (
    id: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) => {
    setter((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const parentCandidates = useMemo(() => {
    const q = parentSearch.trim().toLowerCase();
    return allSkills.filter((sk) => {
      if (subSkillIds.includes(sk.id)) return false;
      if (!q) return true;
      return (
        sk.name.toLowerCase().includes(q) ||
        sk.domain.toLowerCase().includes(q) ||
        sk.family.toLowerCase().includes(q)
      );
    });
  }, [allSkills, parentSearch, subSkillIds]);

  const subSkillCandidates = useMemo(() => {
    const q = subSkillSearch.trim().toLowerCase();
    const blocked = new Set<string>();
    if (parentSkillId) {
      const byId = new Map(allSkills.map((s) => [s.id, s]));
      let cur: string | null = parentSkillId;
      while (cur && !blocked.has(cur)) {
        blocked.add(cur);
        const node = byId.get(cur);
        cur = node?.parentSkillId ?? null;
      }
    }
    return allSkills.filter((sk) => {
      if (blocked.has(sk.id)) return false;
      if (!q) return true;
      return (
        sk.name.toLowerCase().includes(q) ||
        sk.domain.toLowerCase().includes(q) ||
        sk.family.toLowerCase().includes(q)
      );
    });
  }, [allSkills, subSkillSearch, parentSkillId]);

  const habitCandidates = useMemo(() => {
    const q = habitSearch.trim().toLowerCase();
    return habits.filter((h) => {
      if (!q) return true;
      return h.title.toLowerCase().includes(q);
    });
  }, [habits, habitSearch]);

  const resourceCandidates = useMemo(() => {
    const q = resourceSearch.trim().toLowerCase();
    return allResources.filter((r) => {
      if (r.status === "dropped") return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.platformOrAuthor.toLowerCase().includes(q)
      );
    });
  }, [allResources, resourceSearch]);

  const submitSkill = (keepOpen: boolean) => {
    const cleanName = name.trim();
    if (!cleanName) {
      nameInputRef.current?.focus();
      return;
    }
    onCreate(
      {
        name: cleanName,
        family,
        domain: domain.trim() || "General",
        level,
        status,
        parentSkillId,
        prerequisiteIds: [],
        linkedHabitIds,
        proofOfWork,
        notes: isRichHtmlEmpty(notesHtml) ? null : notesHtml,
      },
      linkedResourceIds,
      subSkillIds,
    );
    if (keepOpen) {
      setAddedCount((c) => c + 1);
      resetForm();
      requestAnimationFrame(() => nameInputRef.current?.focus());
    } else {
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 md:p-6 bg-black/50 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Add Skill Node"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submitSkill(false);
        }}
        className="w-full sm:max-w-5xl h-[94dvh] sm:h-auto sm:max-h-[90vh] rounded-t-2xl sm:rounded-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile grab hint */}
        <div className="sm:hidden flex justify-center pt-2 pb-0.5 shrink-0">
          <span
            className="w-10 h-1 rounded-full opacity-35"
            style={{ backgroundColor: "var(--text-muted)" }}
          />
        </div>

        {/* Sticky Header */}
        <header
          className="shrink-0 border-b px-4 sm:px-6 pt-3 pb-3.5 space-y-2.5"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 text-[11.5px]">
              <SkillRankEmblem level={level} status={status} size={16} />
              <span className="font-semibold" style={{ color: "var(--text-primary)" }}>
                New Skill Node
              </span>
              <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
                ·
              </span>
              <span className="truncate" style={{ color: "var(--text-muted)" }}>
                {family} / {domain}
              </span>
              {addedCount > 0 && (
                <>
                  <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
                    ·
                  </span>
                  <span className="tabular-nums font-medium" style={{ color: "var(--evergreen)" }}>
                    {addedCount} added
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={!name.trim()}
                onClick={() => submitSkill(true)}
                className="hidden sm:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1 cursor-pointer disabled:opacity-45 hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add &amp; Another</span>
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-45 transition-opacity hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Create Skill
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ color: "var(--text-muted)" }}
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <input
            ref={nameInputRef}
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Skill name (e.g. Docker, Boxing Footwork, System Design)…"
            className="w-full text-xl sm:text-[22px] font-semibold tracking-tight bg-transparent border-0 outline-none focus:outline-none focus:ring-0 p-0"
            style={{ color: "var(--text-primary)" }}
            aria-label="Skill name"
          />
        </header>

        {/* Scrollable Two-Column Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          <div
            className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(320px,0.95fr)] divide-y lg:divide-y-0 lg:divide-x"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            {/* LEFT PRIMARY COLUMN */}
            <div className="p-4 sm:p-6 space-y-5 min-w-0">
              {/* 5-Step Mastery Rank Ladder */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                    Starting Mastery Rank
                  </span>
                  <span className="font-medium tabular-nums" style={{ color: "var(--accent)" }}>
                    {SKILL_LEVEL_LABELS[level]} ({levelIdx + 1}/5)
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1.5">
                  {SKILL_LEVELS.map((lvl) => {
                    const isCurrent = level === lvl;
                    const tileLabel =
                      lvl === "automated-expert"
                        ? "Auto/Exp"
                        : lvl === "power-user"
                          ? "Power"
                          : SKILL_LEVEL_SHORT[lvl];
                    return (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setLevel(lvl)}
                        title={SKILL_LEVEL_LABELS[lvl]}
                        className="px-1 py-2.5 rounded-xl border flex flex-col items-center gap-1.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] min-w-0"
                        style={{
                          borderColor: isCurrent
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          backgroundColor: isCurrent
                            ? "var(--accent-soft)"
                            : "var(--bg-canvas)",
                        }}
                      >
                        <SkillRankEmblem
                          level={lvl}
                          status={isCurrent ? status : "locked"}
                          size={19}
                        />
                        <span
                          className="text-[10px] font-medium truncate max-w-full"
                          style={{
                            color: isCurrent
                              ? "var(--text-primary)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {tileLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Status Segmented Selector */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                  Status
                </span>
                <div
                  className="grid grid-cols-3 gap-1 p-1 rounded-xl border"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  {(["locked", "leveling-up", "self-identity"] as LevelUpSkillStatus[]).map(
                    (st) => {
                      const active = status === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatus(st)}
                          className="h-9 px-2 rounded-lg text-xs font-medium cursor-pointer transition-colors truncate"
                          style={{
                            backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                            color: active
                              ? st === "self-identity"
                                ? "var(--evergreen)"
                                : st === "leveling-up"
                                  ? "var(--accent)"
                                  : "var(--text-primary)"
                              : "var(--text-muted)",
                            boxShadow: active ? "var(--shadow-card)" : "none",
                          }}
                        >
                          {SKILL_STATUS_LABELS[st]}
                        </button>
                      );
                    },
                  )}
                </div>
              </div>

              {/* Borderless Rich-Text Markdown Notes */}
              <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                    Notes
                  </span>
                  <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                    Markdown shortcuts
                  </span>
                </div>
                <div
                  className="rounded-xl border px-4 py-3"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <TiptapEditor
                    key={`create-skill-notes-${editorKey}`}
                    docId={`levelup-create-skill-${editorKey}`}
                    content={notesHtml}
                    variant="borderless"
                    minHeight={220}
                    placeholder="Mental models, blind spots, next milestone, standards for leveling up…"
                    onChange={(html) => setNotesHtml(html)}
                  />
                </div>
              </div>
            </div>

            {/* RIGHT SIDE COLUMN: Classification, Proof of Work, Prerequisites, Habits, Resources */}
            <div
              className="p-4 sm:p-6 space-y-5 min-w-0"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface-subtle)",
              }}
            >
              {/* Family & Domain */}
              <section className="space-y-2.5">
                <h3 className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                  Placement
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      Family
                    </span>
                    <select
                      value={family}
                      onChange={(e) => handleFamilyChange(e.target.value as LevelUpFamily)}
                      className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {families.map((f) => (
                        <option key={f} value={f}>
                          {f}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px]" style={{ color: "var(--text-secondary)" }}>
                      Domain
                    </span>
                    <select
                      value={domain}
                      onChange={(e) => setDomain(e.target.value)}
                      className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {!domains.includes(domain) && domain && (
                        <option value={domain}>{domain}</option>
                      )}
                      {domains.map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              </section>

              {/* Proof of Work */}
              <section className="pt-4 border-t space-y-2.5" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold tracking-wide inline-flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Proof of Work ({proofOfWork.length})</span>
                  </h3>
                </div>
                <div className="space-y-1.5">
                  <input
                    type="text"
                    value={proofTitle}
                    onChange={(e) => setProofTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        addProof();
                      }
                    }}
                    placeholder="Evidence title (e.g. Shipped Dockerized API)…"
                    className="w-full h-8.5 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      value={proofUrl}
                      onChange={(e) => setProofUrl(e.target.value)}
                      placeholder="Link URL (optional)"
                      className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <button
                      type="button"
                      disabled={!proofTitle.trim()}
                      onClick={addProof}
                      className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer disabled:opacity-40 hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        borderColor: "var(--border-strong)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-primary)",
                      }}
                    >
                      Add
                    </button>
                  </div>
                </div>
                {proofOfWork.length > 0 && (
                  <div className="space-y-1">
                    {proofOfWork.map((p) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                        }}
                      >
                        <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                          {p.title}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setProofOfWork((prev) => prev.filter((x) => x.id !== p.id))
                          }
                          className="p-0.5 rounded hover:text-[var(--danger)] cursor-pointer shrink-0"
                          style={{ color: "var(--text-muted)" }}
                          aria-label="Remove proof"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Parent Skill */}
              <section className="pt-4 border-t space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold tracking-wide inline-flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Parent Skill</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowParentPicker((v) => !v)}
                    className="text-[11.5px] font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    {showParentPicker ? "Done" : parentSkillId ? "Change" : "+ Select"}
                  </button>
                </div>

                {parentSkillId && (() => {
                  const sk = allSkills.find((s) => s.id === parentSkillId);
                  if (!sk) return null;
                  return (
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => setParentSkillId(null)}
                        className="h-6.5 px-2 rounded-md border text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                        style={{
                          borderColor: "var(--accent)",
                          backgroundColor: "var(--accent-soft)",
                          color: "var(--accent)",
                        }}
                      >
                        <span>{sk.name}</span>
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })()}

                {showParentPicker && (
                  <div className="rounded-xl border p-2 space-y-1.5" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}>
                    <div className="relative">
                      <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} />
                      <input
                        type="text"
                        value={parentSearch}
                        onChange={(e) => setParentSearch(e.target.value)}
                        placeholder="Search parent skill…"
                        className="w-full h-7.5 pl-6.5 pr-2 rounded-md border text-xs focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <div className="max-h-32 overflow-y-auto space-y-0.5">
                      {parentCandidates.map((sk) => {
                        const active = parentSkillId === sk.id;
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() => {
                              setParentSkillId(active ? null : sk.id);
                              setSubSkillIds((prev) => prev.filter((id) => id !== sk.id));
                              setShowParentPicker(false);
                            }}
                            className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{ backgroundColor: active ? "var(--accent-soft)" : "transparent" }}
                          >
                            <span className="truncate font-medium" style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}>
                              {sk.name}
                            </span>
                            {active && <Check className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Sub-Skills */}
              <section className="pt-4 border-t space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold tracking-wide inline-flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                    <GitBranch className="w-3.5 h-3.5" />
                    <span>Sub-Skills ({subSkillIds.length})</span>
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowSubSkillPicker((v) => !v)}
                    className="text-[11.5px] font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    {showSubSkillPicker ? "Done" : "+ Attach"}
                  </button>
                </div>

                {subSkillIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {subSkillIds.map((sid) => {
                      const sk = allSkills.find((s) => s.id === sid);
                      if (!sk) return null;
                      return (
                        <button
                          key={sid}
                          type="button"
                          onClick={() => toggleInList(sid, setSubSkillIds)}
                          className="h-6.5 px-2 rounded-md border text-[11px] inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            borderColor: "var(--accent)",
                            backgroundColor: "var(--accent-soft)",
                            color: "var(--accent)",
                          }}
                        >
                          <span>{sk.name}</span>
                          <X className="w-2.5 h-2.5" />
                        </button>
                      );
                    })}
                  </div>
                )}

                {showSubSkillPicker && (
                  <div className="rounded-xl border p-2 space-y-1.5" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}>
                    <div className="relative">
                      <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" style={{ color: "var(--text-muted)" }} />
                      <input
                        type="text"
                        value={subSkillSearch}
                        onChange={(e) => setSubSkillSearch(e.target.value)}
                        placeholder="Search sub-skills…"
                        className="w-full h-7.5 pl-6.5 pr-2 rounded-md border text-xs focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      />
                    </div>
                    <div className="max-h-32 overflow-y-auto space-y-0.5">
                      {subSkillCandidates.map((sk) => {
                        const active = subSkillIds.includes(sk.id);
                        return (
                          <button
                            key={sk.id}
                            type="button"
                            onClick={() => toggleInList(sk.id, setSubSkillIds)}
                            className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                            style={{ backgroundColor: active ? "var(--accent-soft)" : "transparent" }}
                          >
                            <span className="truncate font-medium" style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}>
                              {sk.name}
                            </span>
                            {active && <Check className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </section>

              {/* Linked Habits */}
              {habits.length > 0 && (
                <section className="pt-4 border-t space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold tracking-wide inline-flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                      <Repeat className="w-3.5 h-3.5" />
                      <span>Linked Habits ({linkedHabitIds.length})</span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowHabitPicker((v) => !v)}
                      className="text-[11.5px] font-medium hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      {showHabitPicker ? "Done" : "+ Link"}
                    </button>
                  </div>
                  {showHabitPicker && (
                    <div className="rounded-xl border p-2 space-y-1.5" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}>
                      <input
                        type="text"
                        value={habitSearch}
                        onChange={(e) => setHabitSearch(e.target.value)}
                        placeholder="Filter habits…"
                        className="w-full h-7.5 px-2.5 rounded-md border text-xs focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <div className="max-h-28 overflow-y-auto space-y-0.5">
                        {habitCandidates.map((h) => {
                          const active = linkedHabitIds.includes(h.id);
                          return (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => toggleInList(h.id, setLinkedHabitIds)}
                              className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                              style={{ backgroundColor: active ? "var(--accent-soft)" : "transparent" }}
                            >
                              <span className="truncate font-medium" style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}>
                                {h.title}
                              </span>
                              {active && <Check className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              )}

              {/* Linked Resources */}
              {allResources.filter((r) => r.status !== "dropped").length > 0 && (
                <section className="pt-4 border-t space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
                  <div className="flex items-center justify-between">
                    <h3 className="text-[11px] font-semibold tracking-wide" style={{ color: "var(--text-muted)" }}>
                      Linked Resources ({linkedResourceIds.length})
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowResourcePicker((v) => !v)}
                      className="text-[11.5px] font-medium hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      {showResourcePicker ? "Done" : "+ Link"}
                    </button>
                  </div>
                  {showResourcePicker && (
                    <div className="rounded-xl border p-2 space-y-1.5" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)" }}>
                      <input
                        type="text"
                        value={resourceSearch}
                        onChange={(e) => setResourceSearch(e.target.value)}
                        placeholder="Filter resources…"
                        className="w-full h-7.5 px-2.5 rounded-md border text-xs focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      />
                      <div className="max-h-28 overflow-y-auto space-y-0.5">
                        {resourceCandidates.map((r) => {
                          const active = linkedResourceIds.includes(r.id);
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => toggleInList(r.id, setLinkedResourceIds)}
                              className="w-full text-left px-2 py-1.5 rounded-md text-xs flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                              style={{ backgroundColor: active ? "var(--accent-soft)" : "transparent" }}
                            >
                              <span className="truncate font-medium" style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}>
                                {r.title || "Untitled"}
                              </span>
                              {active && <Check className="w-3 h-3 shrink-0" style={{ color: "var(--accent)" }} />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </section>
              )}
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};
