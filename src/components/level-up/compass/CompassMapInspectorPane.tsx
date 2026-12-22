import React, { useMemo } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  ExternalLink,
  GitBranch,
  Link2,
  ListChecks,
  Plus,
  RotateCcw,
  Target,
  Trash2,
  Trophy,
  X,
} from "lucide-react";
import type {
  CompassNorthStarKey,
  CompassStrategyRole,
  Entry,
  LevelUpCompass,
  LevelUpResource,
  LevelUpSkillNode,
  ListCollection,
  ListItem,
} from "../../../types";
import {
  countSectionBullets,
  FEEDBACK_ROUTE_META,
  getSortedVisionPhotos,
  NORTH_STAR_KEYS,
  NORTH_STAR_META,
  STRATEGY_ROLE_META,
} from "../../../lib/compassUtils";
import { CompassInspector } from "./CompassInspector";
import { CompassMeaningPage } from "./CompassMeaningPage";
import { CompassSectionsPage } from "./CompassSectionsPage";
import { CompassVisionGalleryPage } from "./CompassVisionGalleryPage";

export type MapRingKey =
  | "meaning"
  | "core"
  | "stars"
  | "systems"
  | "plans"
  | "actions"
  | "feedback";

export type MapInspectTarget =
  | null
  | { kind: "meaning" }
  | { kind: "north-star"; key: CompassNorthStarKey }
  | { kind: "code-card"; id: string }
  | { kind: "feedback"; id: string }
  | { kind: "strategies" }
  | { kind: "family"; name: string }
  | { kind: "list"; id: string }
  | { kind: "action"; id: "focus" | "timeline" | "achievements" }
  | { kind: "ring"; ring: MapRingKey };

interface CompassMapInspectorPaneProps {
  compass: LevelUpCompass;
  target: MapInspectTarget;
  families: string[];
  skills: LevelUpSkillNode[];
  resources: LevelUpResource[];
  lists: ListCollection[];
  listItems: ListItem[];
  notes: Entry[];
  focusCount: number;
  recentLogsCount: number;
  achievementsCount: number;
  onSelectTarget: (next: MapInspectTarget) => void;
  onClosePane: () => void;
  onUpdateCompass: (updater: (prev: LevelUpCompass) => LevelUpCompass) => void;
  onOpenAddCard: (categoryId?: string) => void;
  onOpenLogFeedback?: () => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToList: (listId: string) => void;
  onJumpToNote: (noteId: string) => void;
  onJumpToView: (view: "focus" | "timeline" | "achievements" | "lists") => void;
  onToast: (message: string, tone?: "neutral" | "success") => void;
}

const RING_INFO: Record<
  MapRingKey,
  { title: string; subtitle: string; colorVar: string }
> = {
  meaning: {
    title: "Meaning Of Life",
    subtitle: "The core sun anchoring every value, star, and daily action toward happiness.",
    colorVar: "var(--accent)",
  },
  core: {
    title: "Core Of Code",
    subtitle: "Your non-negotiable values, beliefs, paradigms, and decision principles.",
    colorVar: "var(--text-primary)",
  },
  stars: {
    title: "North Stars",
    subtitle: "Purpose, Vision, and Mission forming your directional triangle.",
    colorVar: "var(--accent)",
  },
  systems: {
    title: "Systems & Domains",
    subtitle: "Skill families in Level-Up that turn philosophy into capability.",
    colorVar: "var(--text-secondary)",
  },
  plans: {
    title: "Goals & Plans",
    subtitle: "Linked Kanso lists acting as Goals, Objectives, and tactical Plans.",
    colorVar: "var(--accent)",
  },
  actions: {
    title: "Actions & Outcomes",
    subtitle: "Live execution across Focus, Timeline logs, and captured proof.",
    colorVar: "var(--evergreen)",
  },
  feedback: {
    title: "Feedback Loop",
    subtitle: "Real-world lessons routed back into Systems, Plans, and Actions.",
    colorVar: "var(--evergreen)",
  },
};

const ALL_RINGS: MapRingKey[] = [
  "meaning",
  "core",
  "stars",
  "systems",
  "plans",
  "actions",
  "feedback",
];

const STRATEGY_ROLES: CompassStrategyRole[] = ["goal", "objective", "plan"];

export const CompassMapInspectorPane: React.FC<CompassMapInspectorPaneProps> = ({
  compass,
  target,
  families,
  skills,
  resources,
  lists,
  listItems,
  notes,
  focusCount,
  recentLogsCount,
  achievementsCount,
  onSelectTarget,
  onClosePane,
  onUpdateCompass,
  onOpenAddCard,
  onOpenLogFeedback,
  onJumpToFamily,
  onJumpToList,
  onJumpToNote,
  onJumpToView,
  onToast,
}) => {
  const categoryById = useMemo(
    () => new Map(compass.categories.map((c) => [c.id, c])),
    [compass.categories],
  );
  const listById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const listItemsByList = useMemo(() => {
    const map = new Map<string, ListItem[]>();
    for (const item of listItems) {
      if (!map.has(item.listId)) map.set(item.listId, []);
      map.get(item.listId)!.push(item);
    }
    return map;
  }, [listItems]);

  const toggleFeedbackResolved = (fbId: string) => {
    onUpdateCompass((prev) => ({
      ...prev,
      feedbackEntries: prev.feedbackEntries.map((f) =>
        f.id === fbId ? { ...f, resolved: !f.resolved, updatedAt: new Date().toISOString() } : f,
      ),
    }));
  };

  const renderPaneHeader = (
    eyebrow: string,
    title: string,
    colorVar = "var(--accent)",
    rightSlot?: React.ReactNode,
  ) => (
    <div
      className="px-4 py-3 border-b shrink-0 flex items-start justify-between gap-2"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-surface)",
      }}
    >
      <div className="min-w-0">
        <div
          className="text-[11px] font-medium inline-flex items-center gap-1.5"
          style={{ color: colorVar }}
        >
          <Compass className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">{eyebrow}</span>
        </div>
        <h2
          className="text-base font-semibold truncate mt-0.5"
          style={{ color: "var(--text-primary)" }}
        >
          {title}
        </h2>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {rightSlot}
        <button
          type="button"
          onClick={onClosePane}
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-muted)" }}
          title="Close Inspector"
          aria-label="Close Inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  // Full embedded pages for Meaning, Purpose, Vision, and Mission
  if (target?.kind === "meaning") {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-canvas)" }}>
        <CompassMeaningPage
          embedded
          meaning={compass.meaning}
          notes={notes}
          onBack={() => onSelectTarget({ kind: "ring", ring: "meaning" })}
          onUpdate={(patch) =>
            onUpdateCompass((prev) => ({
              ...prev,
              meaning: { ...prev.meaning, ...patch },
            }))
          }
          onJumpToNote={onJumpToNote}
        />
      </div>
    );
  }

  if (
    target?.kind === "north-star" &&
    (target.key === "purpose" || target.key === "mission")
  ) {
    const key = target.key;
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-canvas)" }}>
        <CompassSectionsPage
          embedded
          star={compass.northStars[key]}
          families={families}
          lists={lists}
          notes={notes}
          onBack={() => onSelectTarget({ kind: "ring", ring: "stars" })}
          onUpdate={(patch) =>
            onUpdateCompass((prev) => ({
              ...prev,
              northStars: {
                ...prev.northStars,
                [key]: { ...prev.northStars[key], ...patch },
              },
            }))
          }
          onJumpToFamily={onJumpToFamily}
          onJumpToList={onJumpToList}
          onJumpToNote={onJumpToNote}
        />
      </div>
    );
  }

  if (target?.kind === "north-star" && target.key === "vision") {
    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-canvas)" }}>
        <CompassVisionGalleryPage
          embedded
          star={compass.northStars.vision}
          onBack={() => onSelectTarget({ kind: "ring", ring: "stars" })}
          onUpdate={(patch) =>
            onUpdateCompass((prev) => ({
              ...prev,
              northStars: {
                ...prev.northStars,
                vision: { ...prev.northStars.vision, ...patch },
              },
            }))
          }
          onToast={onToast}
        />
      </div>
    );
  }

  // Reuse CompassInspector directly for Code Cards, Feedback Entries, and Strategy Link Manager
  if (
    target?.kind === "code-card" ||
    target?.kind === "feedback" ||
    target?.kind === "strategies"
  ) {
    return (
      <div
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
        style={{ backgroundColor: "var(--bg-surface)" }}
      >
        <CompassInspector
          compass={compass}
          selection={target}
          families={families}
          lists={lists}
          listItems={listItems}
          notes={notes}
          onClose={() => onSelectTarget(null)}
          onUpdateCompass={onUpdateCompass}
          onJumpToNote={onJumpToNote}
          onJumpToList={onJumpToList}
          onJumpToFamily={onJumpToFamily}
          onJumpToView={onJumpToView}
        />
      </div>
    );
  }

  // System / Skill Family Inspector
  if (target?.kind === "family") {
    const fam = target.name;
    const famSkills = skills.filter((s) => s.family === fam);
    const activeResources = resources.filter(
      (r) => r.family === fam && r.status === "active",
    );
    const relatedFeedback = compass.feedbackEntries.filter(
      (fb) => fb.targetFamily === fam,
    );

    const toggleCardFamily = (cardId: string) => {
      onUpdateCompass((prev) => ({
        ...prev,
        coreCards: prev.coreCards.map((c) => {
          if (c.id !== cardId) return c;
          const has = c.linkedFamilyNames.includes(fam);
          return {
            ...c,
            linkedFamilyNames: has
              ? c.linkedFamilyNames.filter((f) => f !== fam)
              : [...c.linkedFamilyNames, fam],
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    };

    const toggleStarFamily = (key: CompassNorthStarKey) => {
      onUpdateCompass((prev) => {
        const cur = prev.northStars[key];
        const has = cur.linkedFamilyNames.includes(fam);
        return {
          ...prev,
          northStars: {
            ...prev.northStars,
            [key]: {
              ...cur,
              linkedFamilyNames: has
                ? cur.linkedFamilyNames.filter((f) => f !== fam)
                : [...cur.linkedFamilyNames, fam],
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    };

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        {renderPaneHeader("Systems & Domains", fam)}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
          {/* Quick View Jumps */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJumpToFamily(fam, "skill-tree")}
              className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--accent)",
                color: "var(--accent-fg)",
              }}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Open Skill Tree</span>
            </button>
            <button
              type="button"
              onClick={() => onJumpToFamily(fam, "cockpit")}
              className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open Cockpit</span>
            </button>
          </div>

          <div
            className="text-xs flex items-center gap-2 pb-3 border-b tabular-nums"
            style={{
              borderColor: "var(--border-subtle)",
              color: "var(--text-muted)",
            }}
          >
            <span>{famSkills.length} skills</span>
            <span aria-hidden="true">·</span>
            <span>
              {famSkills.filter((s) => s.status === "leveling-up").length} leveling
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeResources.length} active resources</span>
          </div>

          {/* Connected North Stars */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Linked North Stars
            </h3>
            <div className="space-y-1.5">
              {NORTH_STAR_KEYS.map((key) => {
                const linked = compass.northStars[key].linkedFamilyNames.includes(fam);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleStarFamily(key)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: linked ? "var(--accent)" : "var(--border-subtle)",
                      backgroundColor: linked ? "var(--accent-soft)" : "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span className="font-medium">{NORTH_STAR_META[key].label}</span>
                    {linked ? (
                      <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                    ) : (
                      <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Connected Core of Code Cards */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Linked Core Of Code Cards
            </h3>
            {compass.coreCards.length === 0 ? (
              <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                No Core of Code cards yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {compass.coreCards.map((card) => {
                  const linked = card.linkedFamilyNames.includes(fam);
                  const catName = categoryById.get(card.categoryId)?.name ?? "Core";
                  return (
                    <button
                      key={card.id}
                      type="button"
                      onClick={() => toggleCardFamily(card.id)}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left text-xs cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        borderColor: linked ? "var(--accent)" : "var(--border-subtle)",
                        backgroundColor: linked ? "var(--accent-soft)" : "var(--bg-canvas)",
                      }}
                    >
                      <div className="min-w-0">
                        <div className="font-medium truncate" style={{ color: "var(--text-primary)" }}>
                          {card.title}
                        </div>
                        <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                          {catName}
                        </div>
                      </div>
                      {linked ? (
                        <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                      ) : (
                        <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Skills Preview */}
          {famSkills.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Skills In This System
              </h3>
              <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {famSkills.slice(0, 12).map((sk) => (
                  <div
                    key={sk.id}
                    className="py-1.5 flex items-center justify-between gap-2 text-xs"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <span className="truncate" style={{ color: "var(--text-primary)" }}>
                      {sk.name}
                    </span>
                    <span
                      className="text-[10.5px] shrink-0 capitalize"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {sk.status.replace("-", " ")}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Related Feedback */}
          {relatedFeedback.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Related Feedback
              </h3>
              <div className="space-y-1.5">
                {relatedFeedback.map((fb) => (
                  <div
                    key={fb.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTarget({ kind: "feedback", id: fb.id })}
                      className="min-w-0 flex-1 text-left truncate hover:underline cursor-pointer font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {fb.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFeedbackResolved(fb.id)}
                      className="text-[10.5px] cursor-pointer shrink-0 hover:underline"
                      style={{ color: fb.resolved ? "var(--text-muted)" : "var(--evergreen)" }}
                    >
                      {fb.resolved ? "Resolved" : "Mark resolved"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }

  // Goal / Objective / Plan Strategy List Inspector
  if (target?.kind === "list") {
    const link = compass.strategyLinks.find((l) => l.listId === target.id);
    const list = listById.get(target.id);
    const items = listItemsByList.get(target.id) ?? [];
    const doneCount = items.filter((i) => i.status === "done").length;
    const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;
    const relatedFeedback = compass.feedbackEntries.filter(
      (fb) => fb.targetListId === target.id,
    );

    const setRole = (role: CompassStrategyRole) => {
      if (!link) return;
      onUpdateCompass((prev) => ({
        ...prev,
        strategyLinks: prev.strategyLinks.map((l) =>
          l.id === link.id ? { ...l, role } : l,
        ),
      }));
    };

    const toggleStarList = (key: CompassNorthStarKey) => {
      onUpdateCompass((prev) => {
        const cur = prev.northStars[key];
        const has = cur.linkedListIds.includes(target.id);
        return {
          ...prev,
          northStars: {
            ...prev.northStars,
            [key]: {
              ...cur,
              linkedListIds: has
                ? cur.linkedListIds.filter((id) => id !== target.id)
                : [...cur.linkedListIds, target.id],
              updatedAt: new Date().toISOString(),
            },
          },
        };
      });
    };

    const unlinkStrategy = () => {
      if (!link) return;
      onUpdateCompass((prev) => ({
        ...prev,
        strategyLinks: prev.strategyLinks.filter((l) => l.id !== link.id),
      }));
      onSelectTarget({ kind: "ring", ring: "plans" });
      onToast("Unlinked list from Compass");
    };

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        {renderPaneHeader(
          link ? `Goals & Plans · ${STRATEGY_ROLE_META[link.role].label}` : "Goals & Plans",
          list?.title || "Missing List",
        )}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
          <div className="flex flex-wrap gap-2">
            {list && (
              <button
                type="button"
                onClick={() => onJumpToList(list.id)}
                className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                <Link2 className="w-3.5 h-3.5" />
                <span>Open In Lists</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onSelectTarget({ kind: "strategies" })}
              className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              <span>Manage All Lists</span>
            </button>
          </div>

          {/* Strategy Role Editor */}
          {link && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Strategy Role
              </h3>
              <div
                className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                {STRATEGY_ROLES.map((r) => {
                  const active = link.role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className="py-1.5 text-[11px] font-medium rounded-md cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? "var(--accent)" : "transparent",
                        color: active ? "var(--accent-fg)" : "var(--text-secondary)",
                      }}
                    >
                      {STRATEGY_ROLE_META[r].label}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Progress */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between text-xs tabular-nums">
              <span style={{ color: "var(--text-secondary)" }}>Progress</span>
              <span style={{ color: "var(--text-muted)" }}>
                {doneCount} / {items.length} done ({pct}%)
              </span>
            </div>
            <div
              className="h-1.5 rounded-full overflow-hidden"
              style={{ backgroundColor: "var(--bg-canvas)" }}
            >
              <div
                className="h-full rounded-full transition-all"
                style={{
                  width: `${pct}%`,
                  backgroundColor: "var(--accent)",
                }}
              />
            </div>
          </section>

          {/* Linked North Stars */}
          <section className="space-y-2">
            <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Linked North Stars
            </h3>
            <div className="space-y-1.5">
              {NORTH_STAR_KEYS.map((key) => {
                const linked = compass.northStars[key].linkedListIds.includes(target.id);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => toggleStarList(key)}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: linked ? "var(--accent)" : "var(--border-subtle)",
                      backgroundColor: linked ? "var(--accent-soft)" : "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <span className="font-medium">{NORTH_STAR_META[key].label}</span>
                    {linked ? (
                      <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                    ) : (
                      <Plus className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Items Preview */}
          {items.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Items Preview
              </h3>
              <div className="divide-y" style={{ borderColor: "var(--border-subtle)" }}>
                {items.slice(0, 14).map((item) => (
                  <div
                    key={item.id}
                    className="py-1.5 flex items-center gap-2 text-xs"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{
                        backgroundColor:
                          item.status === "done"
                            ? "var(--evergreen)"
                            : "var(--border-strong)",
                      }}
                    />
                    <span
                      className={`truncate ${item.status === "done" ? "line-through opacity-60" : ""}`}
                      style={{ color: "var(--text-primary)" }}
                    >
                      {item.title}
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Related Feedback */}
          {relatedFeedback.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Related Feedback
              </h3>
              <div className="space-y-1.5">
                {relatedFeedback.map((fb) => (
                  <button
                    key={fb.id}
                    type="button"
                    onClick={() => onSelectTarget({ kind: "feedback", id: fb.id })}
                    className="w-full text-left px-3 py-2 rounded-lg border text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer truncate"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {fb.title}
                  </button>
                ))}
              </div>
            </section>
          )}

          {link && (
            <div className="pt-3 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <button
                type="button"
                onClick={unlinkStrategy}
                className="text-xs inline-flex items-center gap-1.5 cursor-pointer hover:underline"
                style={{ color: "var(--text-muted)" }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Unlink from Compass</span>
              </button>
            </div>
          )}
        </div>
      </div>
    );
  }

  // Action Station Inspector
  if (target?.kind === "action") {
    const meta =
      target.id === "focus"
        ? {
            title: "Focus Actions",
            desc: "Daily execution items translating your Plans into concrete progress.",
            count: `${focusCount} active`,
            icon: <Target className="w-4 h-4" style={{ color: "var(--evergreen)" }} />,
            btn: "Open Focus View",
          }
        : target.id === "timeline"
          ? {
              title: "Timeline Logs",
              desc: "Recent journaled activity, reflections, and chronological proof.",
              count: `${recentLogsCount} logs`,
              icon: <ListChecks className="w-4 h-4" style={{ color: "var(--evergreen)" }} />,
              btn: "Open Timeline View",
            }
          : {
              title: "Outcomes & Proof",
              desc: "Captured milestones, wins, and evidence showing growth over time.",
              count: `${achievementsCount} entries`,
              icon: <Trophy className="w-4 h-4" style={{ color: "var(--evergreen)" }} />,
              btn: "Open Outcomes View",
            };

    const relatedFeedback =
      target.id === "focus"
        ? compass.feedbackEntries.filter((fb) => fb.routes.includes("revise-action"))
        : [];

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        {renderPaneHeader("Actions & Outcomes", meta.title, "var(--evergreen)")}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium tabular-nums" style={{ color: "var(--evergreen)" }}>
              {meta.icon}
              <span>{meta.count}</span>
            </div>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
              {meta.desc}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onJumpToView(target.id)}
              className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: "var(--evergreen)",
                color: "var(--bg-canvas)",
              }}
            >
              <span>{meta.btn}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            {onOpenLogFeedback && (
              <button
                type="button"
                onClick={onOpenLogFeedback}
                className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Log Feedback</span>
              </button>
            )}
          </div>

          {relatedFeedback.length > 0 && (
            <section className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Action Revision Feedback
              </h3>
              <div className="space-y-1.5">
                {relatedFeedback.map((fb) => (
                  <div
                    key={fb.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectTarget({ kind: "feedback", id: fb.id })}
                      className="min-w-0 flex-1 text-left truncate hover:underline cursor-pointer font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {fb.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleFeedbackResolved(fb.id)}
                      className="text-[10.5px] cursor-pointer shrink-0 hover:underline"
                      style={{ color: fb.resolved ? "var(--text-muted)" : "var(--evergreen)" }}
                    >
                      {fb.resolved ? "Resolved" : "Resolve"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </div>
    );
  }

  // Ring Summary Inspector (when clicking an orbital ring line or legend item)
  if (target?.kind === "ring") {
    const info = RING_INFO[target.ring];

    let quickAdd: React.ReactNode = null;
    if (target.ring === "meaning") {
      quickAdd = (
        <button
          type="button"
          onClick={() => onSelectTarget({ kind: "meaning" })}
          className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
        >
          <span>Edit Meaning Page</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      );
    } else if (target.ring === "core") {
      quickAdd = (
        <button
          type="button"
          onClick={() => onOpenAddCard()}
          className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Add Code Card</span>
        </button>
      );
    } else if (target.ring === "plans") {
      quickAdd = (
        <button
          type="button"
          onClick={() => onSelectTarget({ kind: "strategies" })}
          className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Link Strategy List</span>
        </button>
      );
    } else if (target.ring === "feedback" && onOpenLogFeedback) {
      quickAdd = (
        <button
          type="button"
          onClick={onOpenLogFeedback}
          className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          style={{ backgroundColor: "var(--evergreen)", color: "var(--bg-canvas)" }}
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Log Feedback</span>
        </button>
      );
    } else if (target.ring === "systems") {
      quickAdd = (
        <button
          type="button"
          onClick={() => families[0] && onJumpToFamily(families[0], "skill-tree")}
          className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        >
          <GitBranch className="w-3.5 h-3.5" />
          <span>Open Skill Tree</span>
        </button>
      );
    } else if (target.ring === "actions") {
      quickAdd = (
        <button
          type="button"
          onClick={() => onJumpToView("focus")}
          className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        >
          <Target className="w-3.5 h-3.5" />
          <span>Open Focus</span>
        </button>
      );
    }

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        {renderPaneHeader("Orbital Ring", info.title, info.colorVar)}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
            {info.subtitle}
          </p>
          {quickAdd && <div>{quickAdd}</div>}

          <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
            {target.ring === "meaning" && (
              <button
                type="button"
                onClick={() => onSelectTarget({ kind: "meaning" })}
                className="w-full text-left px-3 py-2.5 rounded-lg border cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
              >
                <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  {compass.meaning.statement.trim() || "Meaning Of Life → Happiness"}
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Click to open full editor
                </div>
              </button>
            )}

            {target.ring === "core" &&
              (compass.coreCards.length === 0 ? (
                <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                  No Core of Code cards yet.
                </p>
              ) : (
                compass.coreCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onSelectTarget({ kind: "code-card", id: card.id })}
                    className="w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate" style={{ color: "var(--text-primary)" }}>
                        {card.title}
                      </div>
                      <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                        {categoryById.get(card.categoryId)?.name ?? "Core"}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                  </button>
                ))
              ))}

            {target.ring === "stars" &&
              NORTH_STAR_KEYS.map((key) => {
                const star = compass.northStars[key];
                const meta =
                  key === "purpose"
                    ? `${star.sections?.length ?? 0} sections · ${countSectionBullets(star.sections)} bullets`
                    : key === "vision"
                      ? `${getSortedVisionPhotos(star.visionPhotos).length} photos`
                      : star.horizon.trim() || "Edit Mission";
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => onSelectTarget({ kind: "north-star", key })}
                    className="w-full text-left px-3 py-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                        {NORTH_STAR_META[key].label}
                      </div>
                      <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                        {meta}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                  </button>
                );
              })}

            {target.ring === "systems" &&
              families.map((fam) => {
                const count = skills.filter((s) => s.family === fam).length;
                return (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => onSelectTarget({ kind: "family", name: fam })}
                    className="w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate" style={{ color: "var(--text-primary)" }}>
                        {fam}
                      </div>
                      <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                        {count} skills
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                  </button>
                );
              })}

            {target.ring === "plans" &&
              (compass.strategyLinks.length === 0 ? (
                <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                  No linked strategy lists yet.
                </p>
              ) : (
                compass.strategyLinks.map((link) => {
                  const list = listById.get(link.listId);
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => onSelectTarget({ kind: "list", id: link.listId })}
                      className="w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium truncate" style={{ color: "var(--text-primary)" }}>
                          {list?.title || "Missing list"}
                        </div>
                        <div className="text-[10.5px]" style={{ color: "var(--accent)" }}>
                          {STRATEGY_ROLE_META[link.role].label}
                        </div>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                    </button>
                  );
                })
              ))}

            {target.ring === "actions" &&
              ([
                { id: "focus" as const, label: "Focus Actions", meta: `${focusCount} active` },
                { id: "timeline" as const, label: "Timeline Logs", meta: `${recentLogsCount} logs` },
                { id: "achievements" as const, label: "Outcomes & Proof", meta: `${achievementsCount} proof` },
              ]).map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onSelectTarget({ kind: "action", id: act.id })}
                  className="w-full text-left px-3 py-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                >
                  <div>
                    <div className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
                      {act.label}
                    </div>
                    <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                      {act.meta}
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--evergreen)" }} />
                </button>
              ))}

            {target.ring === "feedback" &&
              (compass.feedbackEntries.length === 0 ? (
                <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                  No feedback entries logged yet.
                </p>
              ) : (
                compass.feedbackEntries.map((fb) => (
                  <button
                    key={fb.id}
                    type="button"
                    onClick={() => onSelectTarget({ kind: "feedback", id: fb.id })}
                    className="w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-medium truncate" style={{ color: "var(--text-primary)" }}>
                        {fb.title}
                      </div>
                      <div className="text-[10.5px]" style={{ color: fb.resolved ? "var(--text-muted)" : "var(--evergreen)" }}>
                        {fb.resolved
                          ? "Resolved"
                          : fb.routes.map((r) => FEEDBACK_ROUTE_META[r].shortLabel).join(", ") || "Open"}
                      </div>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                  </button>
                ))
              ))}
          </div>
        </div>
      </div>
    );
  }

  // Default Empty / Overview state when Inspector mode is turned ON
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
      {renderPaneHeader("Map Inspector", "Explore & Edit")}
      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          Click any node or orbital ring on the constellation to view, manage, and edit it right here.
        </p>

        <div className="space-y-1.5">
          {ALL_RINGS.map((ring) => {
            const info = RING_INFO[ring];
            return (
              <button
                key={ring}
                type="button"
                onClick={() => onSelectTarget({ kind: "ring", ring })}
                className="w-full text-left px-3 py-2.5 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <div className="min-w-0 flex items-center gap-2.5">
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{ backgroundColor: info.colorVar }}
                  />
                  <div className="min-w-0">
                    <div
                      className="text-xs font-semibold truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {info.title}
                    </div>
                    <div
                      className="text-[10.5px] truncate"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {info.subtitle}
                    </div>
                  </div>
                </div>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
