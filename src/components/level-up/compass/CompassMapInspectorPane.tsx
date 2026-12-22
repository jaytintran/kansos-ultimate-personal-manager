import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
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
import { CompassInspector, type SiblingNav } from "./CompassInspector";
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

const ACTION_IDS: Array<"focus" | "timeline" | "achievements"> = [
  "focus",
  "timeline",
  "achievements",
];

const STRATEGY_ROLES: CompassStrategyRole[] = ["goal", "objective", "plan"];

function makeSiblingNav<T>(
  items: T[],
  index: number,
  onGo: (item: T) => void,
): SiblingNav | undefined {
  if (items.length <= 1 || index < 0) return undefined;
  return {
    index,
    total: items.length,
    onPrev: index > 0 ? () => onGo(items[index - 1]) : undefined,
    onNext: index < items.length - 1 ? () => onGo(items[index + 1]) : undefined,
  };
}

const PaneEditorialHeader: React.FC<{
  eyebrow: string;
  title: string;
  subtitle?: string;
  accentColor?: string;
  backLabel?: string;
  onBack?: () => void;
  siblingNav?: SiblingNav;
  onClose: () => void;
  children?: React.ReactNode;
}> = ({
  eyebrow,
  title,
  subtitle,
  accentColor = "var(--accent)",
  backLabel,
  onBack,
  siblingNav,
  onClose,
  children,
}) => (
  <div
    className="px-4 pt-3 pb-3.5 border-b shrink-0 space-y-2.5"
    style={{
      borderColor: "var(--border-subtle)",
      background: `linear-gradient(180deg, color-mix(in srgb, ${accentColor} 12%, transparent) 0%, transparent 100%)`,
    }}
  >
    <div className="flex items-center justify-between gap-2">
      <div className="flex items-center gap-2 min-w-0">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="h-7 px-2 -ml-1 rounded-lg inline-flex items-center gap-1 text-[11.5px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0"
            style={{ color: "var(--text-secondary)" }}
            title={`Back to ${backLabel || "parent"}`}
          >
            <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate max-w-[140px]">{backLabel || "Back"}</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-1 shrink-0">
        {siblingNav && siblingNav.total > 1 && (
          <div
            className="inline-flex items-center rounded-lg border overflow-hidden mr-0.5"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface)",
            }}
          >
            <button
              type="button"
              onClick={siblingNav.onPrev}
              disabled={!siblingNav.onPrev}
              className="w-6.5 h-6.5 flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
              style={{ color: "var(--text-secondary)" }}
              title="Previous item"
              aria-label="Previous item"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <span
              className="px-1.5 text-[10px] tabular-nums font-medium select-none"
              style={{ color: "var(--text-muted)" }}
            >
              {siblingNav.index + 1}/{siblingNav.total}
            </span>
            <button
              type="button"
              onClick={siblingNav.onNext}
              disabled={!siblingNav.onNext}
              className="w-6.5 h-6.5 flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 cursor-pointer disabled:cursor-default"
              style={{ color: "var(--text-secondary)" }}
              title="Next item"
              aria-label="Next item"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={onClose}
          className="w-7 h-7 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-muted)" }}
          title="Close Inspector"
          aria-label="Close Inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>

    <div className="space-y-1.5">
      <div
        className="text-[11px] font-semibold uppercase tracking-wider inline-flex items-center gap-1.5"
        style={{ color: accentColor }}
      >
        <span
          className="w-1.5 h-1.5 rounded-full shrink-0"
          style={{ backgroundColor: accentColor }}
        />
        <span className="truncate">{eyebrow}</span>
      </div>
      <h2
        className="text-xl font-semibold leading-snug tracking-tight"
        style={{ color: "var(--text-primary)" }}
      >
        {title}
      </h2>
      {subtitle && (
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {subtitle}
        </p>
      )}
      {children}
    </div>
  </div>
);

const PaneTabStrip: React.FC<{
  activeTab: "details" | "links";
  onChange: (tab: "details" | "links") => void;
  linksCount: number;
  accentColor?: string;
}> = ({ activeTab, onChange, linksCount, accentColor = "var(--accent)" }) => (
  <div
    className="px-4 border-b shrink-0 flex items-center gap-4"
    style={{ borderColor: "var(--border-subtle)" }}
  >
    {(
      [
        { id: "details", label: "Details" },
        { id: "links", label: "Links", count: linksCount },
      ] as const
    ).map((tab) => {
      const active = activeTab === tab.id;
      return (
        <button
          key={tab.id}
          type="button"
          onClick={() => onChange(tab.id)}
          className="relative py-2.5 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
          style={{
            color: active ? "var(--text-primary)" : "var(--text-muted)",
          }}
        >
          <span>{tab.label}</span>
          {"count" in tab && tab.count > 0 && (
            <span
              className="text-[10px] tabular-nums px-1.5 py-0.5 rounded-full font-semibold"
              style={{
                backgroundColor: active
                  ? `color-mix(in srgb, ${accentColor} 16%, transparent)`
                  : "var(--bg-surface-subtle)",
                color: active ? accentColor : "var(--text-muted)",
              }}
            >
              {tab.count}
            </span>
          )}
          {active && (
            <span
              className="absolute inset-x-0 bottom-0 h-[2px] rounded-t-full"
              style={{ backgroundColor: accentColor }}
            />
          )}
        </button>
      );
    })}
  </div>
);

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
  const [familyTab, setFamilyTab] = useState<"details" | "links">("details");
  const [listTab, setListTab] = useState<"details" | "links">("details");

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
    let backLabel = "Overview";
    let onBack = () => onSelectTarget(null);
    let siblingNav: SiblingNav | undefined;

    if (target.kind === "code-card") {
      backLabel = "Core of Code";
      onBack = () => onSelectTarget({ kind: "ring", ring: "core" });
      const activeCard = compass.coreCards.find((c) => c.id === target.id);
      const sameCat = activeCard
        ? compass.coreCards.filter((c) => c.categoryId === activeCard.categoryId)
        : [];
      const pool = sameCat.length > 1 ? sameCat : compass.coreCards;
      const idx = pool.findIndex((c) => c.id === target.id);
      siblingNav = makeSiblingNav(pool, idx, (c) =>
        onSelectTarget({ kind: "code-card", id: c.id }),
      );
    } else if (target.kind === "feedback") {
      backLabel = "Feedback";
      onBack = () => onSelectTarget({ kind: "ring", ring: "feedback" });
      const idx = compass.feedbackEntries.findIndex((f) => f.id === target.id);
      siblingNav = makeSiblingNav(compass.feedbackEntries, idx, (f) =>
        onSelectTarget({ kind: "feedback", id: f.id }),
      );
    } else if (target.kind === "strategies") {
      backLabel = "Goals & Plans";
      onBack = () => onSelectTarget({ kind: "ring", ring: "plans" });
    }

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
          backLabel={backLabel}
          onBack={onBack}
          siblingNav={siblingNav}
          onClose={onClosePane}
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
    const famIdx = families.indexOf(fam);
    const siblingNav = makeSiblingNav(families, famIdx, (nextFam) =>
      onSelectTarget({ kind: "family", name: nextFam }),
    );
    const famSkills = skills.filter((s) => s.family === fam);
    const activeResources = resources.filter(
      (r) => r.family === fam && r.status === "active",
    );
    const relatedFeedback = compass.feedbackEntries.filter(
      (fb) => fb.targetFamily === fam,
    );
    const linkedStarsCount = NORTH_STAR_KEYS.filter((k) =>
      compass.northStars[k].linkedFamilyNames.includes(fam),
    ).length;
    const linkedCardsCount = compass.coreCards.filter((c) =>
      c.linkedFamilyNames.includes(fam),
    ).length;
    const linksCount = linkedStarsCount + linkedCardsCount + relatedFeedback.length;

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

    const levelingCount = famSkills.filter((s) => s.status === "leveling-up").length;

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        <PaneEditorialHeader
          eyebrow="Systems & Domains"
          title={fam}
          accentColor="var(--text-secondary)"
          backLabel="Systems"
          onBack={() => onSelectTarget({ kind: "ring", ring: "systems" })}
          siblingNav={siblingNav}
          onClose={onClosePane}
        >
          <div
            className="text-xs flex flex-wrap items-center gap-2 tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            <span>{famSkills.length} skills</span>
            <span aria-hidden="true">·</span>
            <span>{levelingCount} leveling</span>
            <span aria-hidden="true">·</span>
            <span>{activeResources.length} active resources</span>
          </div>
        </PaneEditorialHeader>

        <PaneTabStrip
          activeTab={familyTab}
          onChange={setFamilyTab}
          linksCount={linksCount}
          accentColor="var(--accent)"
        />

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
          {familyTab === "details" ? (
            <>
              <section className="space-y-2">
                <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  Skills In This System
                </h3>
                {famSkills.length === 0 ? (
                  <div
                    className="rounded-xl border border-dashed px-3.5 py-5 text-center text-xs"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    No skills in this family yet.
                  </div>
                ) : (
                  <div
                    className="rounded-xl border divide-y overflow-hidden"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    {famSkills.slice(0, 20).map((sk) => (
                      <div
                        key={sk.id}
                        className="px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                          {sk.name}
                        </span>
                        <span
                          className="text-[10.5px] shrink-0 capitalize"
                          style={{
                            color:
                              sk.status === "leveling-up"
                                ? "var(--accent)"
                                : "var(--text-muted)",
                          }}
                        >
                          {sk.status.replace("-", " ")}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {relatedFeedback.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                    Related Feedback
                  </h3>
                  <div
                    className="rounded-xl border divide-y overflow-hidden"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    {relatedFeedback.map((fb) => (
                      <div
                        key={fb.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-[var(--bg-surface-hover)]"
                        style={{ borderColor: "var(--border-subtle)" }}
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
                          className="text-[10.5px] cursor-pointer shrink-0 hover:underline font-medium"
                          style={{ color: fb.resolved ? "var(--text-muted)" : "var(--evergreen)" }}
                        >
                          {fb.resolved ? "Resolved" : "Mark resolved"}
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </>
          ) : (
            <div className="space-y-5">
              {/* Connected North Stars */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  Linked North Stars
                </h3>
                <div
                  className="rounded-xl border divide-y overflow-hidden"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  {NORTH_STAR_KEYS.map((key) => {
                    const linked = compass.northStars[key].linkedFamilyNames.includes(fam);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleStarFamily(key)}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: linked ? "var(--accent-soft)" : undefined,
                          color: linked ? "var(--accent)" : "var(--text-primary)",
                        }}
                      >
                        <span className="font-medium">{NORTH_STAR_META[key].label}</span>
                        <span
                          className="w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center"
                          style={{
                            borderColor: linked ? "var(--accent)" : "var(--border-strong)",
                            backgroundColor: linked ? "var(--accent)" : "transparent",
                            color: "var(--accent-fg)",
                          }}
                        >
                          {linked && <Check className="w-2.5 h-2.5" />}
                        </span>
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
                  <div
                    className="rounded-xl border divide-y overflow-hidden"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    {compass.coreCards.map((card) => {
                      const linked = card.linkedFamilyNames.includes(fam);
                      const catName = categoryById.get(card.categoryId)?.name ?? "Core";
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => toggleCardFamily(card.id)}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: linked ? "var(--accent-soft)" : undefined,
                          }}
                        >
                          <div className="min-w-0">
                            <div className="font-medium truncate" style={{ color: linked ? "var(--accent)" : "var(--text-primary)" }}>
                              {card.title}
                            </div>
                            <div className="text-[10.5px]" style={{ color: "var(--text-muted)" }}>
                              {catName}
                            </div>
                          </div>
                          <span
                            className="w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center"
                            style={{
                              borderColor: linked ? "var(--accent)" : "var(--border-strong)",
                              backgroundColor: linked ? "var(--accent)" : "transparent",
                              color: "var(--accent-fg)",
                            }}
                          >
                            {linked && <Check className="w-2.5 h-2.5" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </div>

        {/* Subtle Footer Bar */}
        <div
          className="px-4 py-2.5 border-t shrink-0 flex items-center gap-2"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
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
              backgroundColor: "var(--bg-surface)",
              color: "var(--text-primary)",
            }}
          >
            <ExternalLink className="w-3.5 h-3.5" />
            <span>Cockpit</span>
          </button>
        </div>
      </div>
    );
  }

  // Goal / Objective / Plan Strategy List Inspector
  if (target?.kind === "list") {
    const linkIdx = compass.strategyLinks.findIndex((l) => l.listId === target.id);
    const link = linkIdx >= 0 ? compass.strategyLinks[linkIdx] : undefined;
    const siblingNav = makeSiblingNav(compass.strategyLinks, linkIdx, (l) =>
      onSelectTarget({ kind: "list", id: l.listId }),
    );
    const list = listById.get(target.id);
    const items = listItemsByList.get(target.id) ?? [];
    const doneCount = items.filter((i) => i.status === "done").length;
    const pct = items.length > 0 ? Math.round((doneCount / items.length) * 100) : 0;
    const relatedFeedback = compass.feedbackEntries.filter(
      (fb) => fb.targetListId === target.id,
    );
    const linkedStarsCount = NORTH_STAR_KEYS.filter((k) =>
      compass.northStars[k].linkedListIds.includes(target.id),
    ).length;
    const linksCount = linkedStarsCount + relatedFeedback.length;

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
        <PaneEditorialHeader
          eyebrow={link ? `Goals & Plans · ${STRATEGY_ROLE_META[link.role].label}` : "Goals & Plans"}
          title={list?.title || "Missing List"}
          accentColor="var(--accent)"
          backLabel="Goals & Plans"
          onBack={() => onSelectTarget({ kind: "ring", ring: "plans" })}
          siblingNav={siblingNav}
          onClose={onClosePane}
        >
          {link && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {STRATEGY_ROLES.map((r) => {
                const active = link.role === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRole(r)}
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors"
                    style={{
                      borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                      backgroundColor: active ? "var(--accent-soft)" : "var(--bg-canvas)",
                      color: active ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {STRATEGY_ROLE_META[r].label}
                  </button>
                );
              })}
            </div>
          )}
        </PaneEditorialHeader>

        <PaneTabStrip
          activeTab={listTab}
          onChange={setListTab}
          linksCount={linksCount}
          accentColor="var(--accent)"
        />

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
          {listTab === "details" ? (
            <>
              {/* Progress */}
              <section
                className="rounded-xl border p-3.5 space-y-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <div className="flex items-center justify-between text-xs tabular-nums">
                  <span className="font-medium" style={{ color: "var(--text-primary)" }}>
                    Progress
                  </span>
                  <span style={{ color: "var(--text-muted)" }}>
                    {doneCount} / {items.length} done ({pct}%)
                  </span>
                </div>
                <div
                  className="h-1.5 rounded-full overflow-hidden"
                  style={{ backgroundColor: "var(--bg-surface-subtle)" }}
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

              {/* Items Preview */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  Items Preview
                </h3>
                {items.length === 0 ? (
                  <div
                    className="rounded-xl border border-dashed px-3.5 py-5 text-center text-xs"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    No items in this list yet.
                  </div>
                ) : (
                  <div
                    className="rounded-xl border divide-y overflow-hidden"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    {items.slice(0, 20).map((item) => (
                      <div
                        key={item.id}
                        className="px-3 py-2 flex items-center gap-2.5 text-xs"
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
                )}
              </section>
            </>
          ) : (
            <div className="space-y-5">
              {/* Linked North Stars */}
              <section className="space-y-2">
                <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  Linked North Stars
                </h3>
                <div
                  className="rounded-xl border divide-y overflow-hidden"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  {NORTH_STAR_KEYS.map((key) => {
                    const linked = compass.northStars[key].linkedListIds.includes(target.id);
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => toggleStarList(key)}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-xs cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: linked ? "var(--accent-soft)" : undefined,
                          color: linked ? "var(--accent)" : "var(--text-primary)",
                        }}
                      >
                        <span className="font-medium">{NORTH_STAR_META[key].label}</span>
                        <span
                          className="w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center"
                          style={{
                            borderColor: linked ? "var(--accent)" : "var(--border-strong)",
                            backgroundColor: linked ? "var(--accent)" : "transparent",
                            color: "var(--accent-fg)",
                          }}
                        >
                          {linked && <Check className="w-2.5 h-2.5" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Related Feedback */}
              {relatedFeedback.length > 0 && (
                <section className="space-y-2">
                  <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                    Related Feedback
                  </h3>
                  <div
                    className="rounded-xl border divide-y overflow-hidden"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    {relatedFeedback.map((fb) => (
                      <button
                        key={fb.id}
                        type="button"
                        onClick={() => onSelectTarget({ kind: "feedback", id: fb.id })}
                        className="w-full text-left px-3 py-2.5 text-xs font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer flex items-center justify-between gap-2"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <span className="truncate">{fb.title}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <button
                type="button"
                onClick={() => onSelectTarget({ kind: "strategies" })}
                className="w-full h-8.5 px-3 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              >
                <span>Manage All Strategy Lists</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Subtle Footer Bar */}
        <div
          className="px-4 py-2.5 border-t shrink-0 flex items-center justify-between gap-2"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
          {list ? (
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
          ) : (
            <span />
          )}

          {link && (
            <button
              type="button"
              onClick={unlinkStrategy}
              className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)]"
              style={{ color: "var(--text-muted)" }}
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Unlink</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Action Station Inspector
  if (target?.kind === "action") {
    const actIdx = ACTION_IDS.indexOf(target.id);
    const siblingNav = makeSiblingNav(ACTION_IDS, actIdx, (id) =>
      onSelectTarget({ kind: "action", id }),
    );
    const meta =
      target.id === "focus"
        ? {
            title: "Focus Actions",
            desc: "Daily execution items translating your Plans into concrete progress.",
            count: `${focusCount} active`,
            icon: <Target className="w-3.5 h-3.5" style={{ color: "var(--evergreen)" }} />,
            btn: "Open Focus View",
          }
        : target.id === "timeline"
          ? {
              title: "Timeline Logs",
              desc: "Recent journaled activity, reflections, and chronological proof.",
              count: `${recentLogsCount} logs`,
              icon: <ListChecks className="w-3.5 h-3.5" style={{ color: "var(--evergreen)" }} />,
              btn: "Open Timeline View",
            }
          : {
              title: "Outcomes & Proof",
              desc: "Captured milestones, wins, and evidence showing growth over time.",
              count: `${achievementsCount} entries`,
              icon: <Trophy className="w-3.5 h-3.5" style={{ color: "var(--evergreen)" }} />,
              btn: "Open Outcomes View",
            };

    const relatedFeedback =
      target.id === "focus"
        ? compass.feedbackEntries.filter((fb) => fb.routes.includes("revise-action"))
        : [];

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        <PaneEditorialHeader
          eyebrow="Actions & Outcomes"
          title={meta.title}
          subtitle={meta.desc}
          accentColor="var(--evergreen)"
          backLabel="Actions"
          onBack={() => onSelectTarget({ kind: "ring", ring: "actions" })}
          siblingNav={siblingNav}
          onClose={onClosePane}
        >
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium tabular-nums"
            style={{
              borderColor: "color-mix(in srgb, var(--evergreen) 35%, var(--border-subtle))",
              backgroundColor: "color-mix(in srgb, var(--evergreen) 11%, var(--bg-surface))",
              color: "var(--evergreen)",
            }}
          >
            {meta.icon}
            <span>{meta.count}</span>
          </div>
        </PaneEditorialHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          {relatedFeedback.length > 0 ? (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Action Revision Feedback
              </h3>
              <div
                className="rounded-xl border divide-y overflow-hidden"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                {relatedFeedback.map((fb) => (
                  <div
                    key={fb.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)" }}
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
                      className="text-[10.5px] cursor-pointer shrink-0 hover:underline font-medium"
                      style={{ color: fb.resolved ? "var(--text-muted)" : "var(--evergreen)" }}
                    >
                      {fb.resolved ? "Resolved" : "Resolve"}
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : (
            <div
              className="rounded-xl border border-dashed px-4 py-6 text-center text-xs"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              Jump directly to {meta.title} below, or capture a new lesson from real-world results.
            </div>
          )}
        </div>

        {/* Subtle Footer Bar */}
        <div
          className="px-4 py-2.5 border-t shrink-0 flex items-center gap-2"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface-subtle)",
          }}
        >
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
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Log Feedback</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // Ring Summary Inspector (when clicking an orbital ring line or legend item)
  if (target?.kind === "ring") {
    const info = RING_INFO[target.ring];
    const ringIdx = ALL_RINGS.indexOf(target.ring);
    const siblingNav = makeSiblingNav(ALL_RINGS, ringIdx, (nextRing) =>
      onSelectTarget({ kind: "ring", ring: nextRing }),
    );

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
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
            color: "var(--text-primary)",
          }}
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
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
            color: "var(--text-primary)",
          }}
        >
          <Target className="w-3.5 h-3.5" />
          <span>Open Focus</span>
        </button>
      );
    }

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        <PaneEditorialHeader
          eyebrow={`Ring ${ringIdx + 1} of ${ALL_RINGS.length}`}
          title={info.title}
          subtitle={info.subtitle}
          accentColor={info.colorVar}
          backLabel="Overview"
          onBack={() => onSelectTarget(null)}
          siblingNav={siblingNav}
          onClose={onClosePane}
        />

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-3">
          {target.ring === "meaning" && (
            <button
              type="button"
              onClick={() => onSelectTarget({ kind: "meaning" })}
              className="w-full text-left px-3.5 py-3 rounded-xl border cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] flex items-center justify-between gap-2"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  {compass.meaning.statement.trim() || "Meaning Of Life → Happiness"}
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                  Click to open full editor
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
            </button>
          )}

          {target.ring === "core" &&
            (compass.coreCards.length === 0 ? (
              <div
                className="rounded-xl border border-dashed px-4 py-6 text-center text-xs"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
              >
                No Core of Code cards yet.
              </div>
            ) : (
              <div
                className="rounded-xl border divide-y overflow-hidden"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
              >
                {compass.coreCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => onSelectTarget({ kind: "code-card", id: card.id })}
                    className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)" }}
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
                ))}
              </div>
            ))}

          {target.ring === "stars" && (
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
            >
              {NORTH_STAR_KEYS.map((key) => {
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
                    className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)" }}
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
            </div>
          )}

          {target.ring === "systems" && (
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
            >
              {families.map((fam) => {
                const count = skills.filter((s) => s.family === fam).length;
                return (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => onSelectTarget({ kind: "family", name: fam })}
                    className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)" }}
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
            </div>
          )}

          {target.ring === "plans" &&
            (compass.strategyLinks.length === 0 ? (
              <div
                className="rounded-xl border border-dashed px-4 py-6 text-center text-xs"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
              >
                No linked strategy lists yet.
              </div>
            ) : (
              <div
                className="rounded-xl border divide-y overflow-hidden"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
              >
                {compass.strategyLinks.map((link) => {
                  const list = listById.get(link.listId);
                  return (
                    <button
                      key={link.id}
                      type="button"
                      onClick={() => onSelectTarget({ kind: "list", id: link.listId })}
                      className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{ borderColor: "var(--border-subtle)" }}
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
                })}
              </div>
            ))}

          {target.ring === "actions" && (
            <div
              className="rounded-xl border divide-y overflow-hidden"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
            >
              {([
                { id: "focus" as const, label: "Focus Actions", meta: `${focusCount} active` },
                { id: "timeline" as const, label: "Timeline Logs", meta: `${recentLogsCount} logs` },
                { id: "achievements" as const, label: "Outcomes & Proof", meta: `${achievementsCount} proof` },
              ]).map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => onSelectTarget({ kind: "action", id: act.id })}
                  className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                  style={{ borderColor: "var(--border-subtle)" }}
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
            </div>
          )}

          {target.ring === "feedback" &&
            (compass.feedbackEntries.length === 0 ? (
              <div
                className="rounded-xl border border-dashed px-4 py-6 text-center text-xs"
                style={{ borderColor: "var(--border-subtle)", color: "var(--text-muted)" }}
              >
                No feedback entries logged yet.
              </div>
            ) : (
              <div
                className="rounded-xl border divide-y overflow-hidden"
                style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
              >
                {compass.feedbackEntries.map((fb) => (
                  <button
                    key={fb.id}
                    type="button"
                    onClick={() => onSelectTarget({ kind: "feedback", id: fb.id })}
                    className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{ borderColor: "var(--border-subtle)" }}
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
                ))}
              </div>
            ))}
        </div>

        {/* Subtle Footer Bar */}
        {quickAdd && (
          <div
            className="px-4 py-2.5 border-t shrink-0 flex items-center justify-between gap-2"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-surface-subtle)",
            }}
          >
            {quickAdd}
          </div>
        )}
      </div>
    );
  }

  // Default Empty / Overview state when Inspector mode is turned ON
  const ringCounts: Record<MapRingKey, number> = {
    meaning: 1,
    core: compass.coreCards.length,
    stars: NORTH_STAR_KEYS.length,
    systems: families.length,
    plans: compass.strategyLinks.length,
    actions: focusCount + recentLogsCount + achievementsCount,
    feedback: compass.feedbackEntries.length,
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
      <PaneEditorialHeader
        eyebrow="Map Inspector"
        title="Explore & Edit"
        subtitle="Click any node or orbital ring on the map to view, manage, and edit it right here."
        accentColor="var(--accent)"
        onClose={onClosePane}
      />

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
        <div
          className="rounded-xl border divide-y overflow-hidden"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-canvas)",
          }}
        >
          {ALL_RINGS.map((ring) => {
            const info = RING_INFO[ring];
            return (
              <button
                key={ring}
                type="button"
                onClick={() => onSelectTarget({ kind: "ring", ring })}
                className="w-full text-left px-3.5 py-3 flex items-center justify-between gap-2.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{ borderColor: "var(--border-subtle)" }}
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
                      className="text-[10.5px] truncate mt-0.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {info.subtitle}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span
                    className="text-[10.5px] tabular-nums font-medium px-1.5 py-0.5 rounded-md"
                    style={{
                      backgroundColor: "var(--bg-surface-subtle)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {ringCounts[ring]}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" style={{ color: "var(--text-muted)" }} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
