import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  Check,
  Compass,
  FileText,
  GitBranch,
  Link2,
  ListChecks,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Target,
  Trophy,
} from "lucide-react";
import type {
  CompassFeedbackRoute,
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
  getCodeCardBodyHtml,
  getSortedVisionPhotos,
  hasRichContent,
  NORTH_STAR_KEYS,
  NORTH_STAR_META,
  STRATEGY_ROLE_META,
} from "../../../lib/compassUtils";
import { RichContent } from "../../RichContent";
import { CompassImage } from "./CompassImage";
import type { CompassSelection } from "./CompassTypes";

interface CompassFlowLensProps {
  compass: LevelUpCompass;
  selection: CompassSelection | null;
  families: string[];
  skills: LevelUpSkillNode[];
  resources: LevelUpResource[];
  lists: ListCollection[];
  listItems: ListItem[];
  notes: Entry[];
  focusCount: number;
  recentLogsCount: number;
  achievementsCount: number;
  onSelect: (sel: CompassSelection) => void;
  onOpenAddCard: (categoryId?: string) => void;
  onOpenManageCategories: () => void;
  onOpenLogFeedback: () => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToList: (listId: string) => void;
  onJumpToNote: (noteId: string) => void;
  onJumpToView: (view: "focus" | "timeline" | "achievements" | "lists") => void;
  onToggleFeedbackResolved: (id: string) => void;
}

const VerticalConnector: React.FC = () => (
  <div
    className="group flex flex-col items-center py-2 select-none"
    aria-hidden="true"
  >
    <svg
      width="20"
      height="34"
      viewBox="0 0 20 34"
      fill="none"
      className="transition-colors duration-200 text-[var(--spine-line)] group-hover:text-[var(--accent)]"
    >
      <path
        d="M10 1V30M4.5 24.5L10 30L15.5 24.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  </div>
);

export const CompassFlowLens: React.FC<CompassFlowLensProps> = ({
  compass,
  selection,
  families,
  skills,
  resources,
  lists,
  listItems,
  notes,
  focusCount,
  recentLogsCount,
  achievementsCount,
  onSelect,
  onOpenAddCard,
  onOpenManageCategories,
  onOpenLogFeedback,
  onJumpToFamily,
  onJumpToList,
  onJumpToNote,
  onJumpToView,
  onToggleFeedbackResolved,
}) => {
  const [activeCategoryId, setActiveCategoryId] = useState<string>("all");
  const [feedbackFilter, setFeedbackFilter] = useState<"open" | "all" | "resolved">("open");

  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const listById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const listStats = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const item of listItems) {
      const cur = map.get(item.listId) ?? { total: 0, done: 0 };
      cur.total += 1;
      if (item.status === "done") cur.done += 1;
      map.set(item.listId, cur);
    }
    return map;
  }, [listItems]);

  const visibleCards = useMemo(() => {
    if (activeCategoryId === "all") return compass.coreCards;
    return compass.coreCards.filter((c) => c.categoryId === activeCategoryId);
  }, [compass.coreCards, activeCategoryId]);

  const cardCountByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const c of compass.coreCards) {
      map.set(c.categoryId, (map.get(c.categoryId) ?? 0) + 1);
    }
    return map;
  }, [compass.coreCards]);

  const familyStats = useMemo(() => {
    const map = new Map<
      string,
      { skills: number; leveling: number; active: number }
    >();
    for (const fam of families) map.set(fam, { skills: 0, leveling: 0, active: 0 });
    for (const s of skills) {
      const cur = map.get(s.family);
      if (cur) {
        cur.skills += 1;
        if (s.status === "leveling-up") cur.leveling += 1;
      }
    }
    for (const r of resources) {
      if (r.family && r.status === "active") {
        const cur = map.get(r.family);
        if (cur) cur.active += 1;
      }
    }
    return map;
  }, [families, skills, resources]);

  const categoryById = useMemo(
    () => new Map(compass.categories.map((c) => [c.id, c])),
    [compass.categories],
  );

  const visibleFeedback = useMemo(() => {
    return compass.feedbackEntries.filter((fb) => {
      if (feedbackFilter === "open") return !fb.resolved;
      if (feedbackFilter === "resolved") return fb.resolved;
      return true;
    });
  }, [compass.feedbackEntries, feedbackFilter]);

  const activeCategoryPrompt =
    activeCategoryId !== "all"
      ? categoryById.get(activeCategoryId)?.prompt
      : undefined;

  const isSelected = (kind: CompassSelection["kind"], keyOrId?: string) => {
    if (!selection || selection.kind !== kind) return false;
    if (selection.kind === "north-star") return selection.key === keyOrId;
    if (selection.kind === "code-card") return selection.id === keyOrId;
    if (selection.kind === "feedback") return selection.id === keyOrId;
    return true;
  };

  const strategiesByRole: Record<CompassStrategyRole, typeof compass.strategyLinks> = {
    goal: compass.strategyLinks.filter((s) => s.role === "goal"),
    objective: compass.strategyLinks.filter((s) => s.role === "objective"),
    plan: compass.strategyLinks.filter((s) => s.role === "plan"),
  };

  const triggerRouteJump = (
    route: CompassFeedbackRoute,
    targetFamily: string | null,
    targetListId: string | null,
  ) => {
    if (route === "exp-system") {
      if (targetFamily) onJumpToFamily(targetFamily, "skill-tree");
      else if (families[0]) onJumpToFamily(families[0], "skill-tree");
    } else if (route === "revise-plan") {
      if (targetListId && listById.has(targetListId)) onJumpToList(targetListId);
      else onJumpToView("lists");
    } else {
      onJumpToView("focus");
    }
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 lg:px-8 py-6">
      <div className="max-w-4xl mx-auto pb-16">
        {/* Sleek Unified Feedback Loop Return Rail on Desktop (GPU-friendly CSS dashed lines) */}
        <div className="relative flex gap-4 lg:gap-6">
          <div
            className="hidden md:flex flex-col items-center shrink-0 w-9 pt-[156px] pb-16 select-none group"
            title="Feedback loops back up to Core of Code, Systems, and Plans"
            aria-hidden="true"
          >
            {/* Top Return Elbow curving right toward Core of Code */}
            <svg
              width="36"
              height="32"
              viewBox="0 0 36 32"
              fill="none"
              className="shrink-0 transition-colors duration-150 text-[var(--spine-line)] group-hover:text-[var(--accent)]"
            >
              <path
                d="M18 32V16C18 11.5817 21.5817 8 26 8H33M28.5 3.5L33 8L28.5 12.5"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>

            {/* Upper subtle dotted rail (pure CSS gradient, zero SVG repaint cost on scroll) */}
            <div
              className="flex-1 w-[2px] opacity-80 transition-colors duration-150 bg-[repeating-linear-gradient(to_bottom,var(--spine-line)_0px,var(--spine-line)_2px,transparent_2px,transparent_7px)] group-hover:bg-[repeating-linear-gradient(to_bottom,var(--accent)_0px,var(--accent)_2px,transparent_2px,transparent_7px)]"
            />

            {/* Subtle rotated label chip */}
            <span
              className="my-2 px-1 py-2 rounded-full border text-[9.5px] font-medium tracking-[0.14em] uppercase [writing-mode:vertical-rl] rotate-180"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-muted)",
              }}
            >
              Feedback Loop
            </span>

            {/* Lower subtle dashed rail (pure CSS gradient) */}
            <div
              className="flex-1 w-[2px] opacity-80 transition-colors duration-150 bg-[repeating-linear-gradient(to_bottom,var(--spine-line)_0px,var(--spine-line)_4px,transparent_4px,transparent_9px)] group-hover:bg-[repeating-linear-gradient(to_bottom,var(--accent)_0px,var(--accent)_4px,transparent_4px,transparent_9px)]"
            />

            {/* Bottom Intake Elbow curving in from Feedback section */}
            <svg
              width="36"
              height="28"
              viewBox="0 0 36 28"
              fill="none"
              className="shrink-0 transition-colors duration-200 text-[var(--spine-line)] group-hover:text-[var(--accent)]"
            >
              <path
                d="M35 20H26C21.5817 20 18 16.4183 18 12V0"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div className="flex-1 min-w-0">
            {/* 1. Meaning of Life -> Happiness (Clean collapsed card, click to open rich Markdown page) */}
            <section
              onClick={() => onSelect({ kind: "meaning" })}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelect({ kind: "meaning" });
                }
              }}
              className="group w-full text-left rounded-xl border px-5 py-5 sm:px-6 sm:py-5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] hover:border-[var(--accent)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: isSelected("meaning")
                  ? "var(--accent)"
                  : "var(--border-subtle)",
              }}
            >
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-3.5 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 transition-colors group-hover:border-[var(--accent)]"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--accent)",
                    }}
                  >
                    <Compass className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 space-y-0.5">
                    <div
                      className="text-sm sm:text-base font-semibold tracking-tight truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      Meaning of Life → Happiness
                    </div>
                    <div
                      className="text-xs flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums"
                      style={{ color: "var(--text-muted)" }}
                    >
                      <span>
                        {compass.meaning.linkedNoteIds.length}{" "}
                        {compass.meaning.linkedNoteIds.length === 1
                          ? "linked note"
                          : "linked notes"}
                      </span>
                      {(hasRichContent(compass.meaning.bodyHtml) ||
                        compass.meaning.summary.trim().length > 0 ||
                        compass.meaning.statement.trim().length > 0) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Page written</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <span
                  className="text-xs font-medium inline-flex items-center gap-1.5 shrink-0 transition-transform group-hover:translate-x-0.5"
                  style={{ color: "var(--accent)" }}
                >
                  <span className="hidden sm:inline">Open page</span>
                  <ArrowRight className="w-4 h-4" />
                </span>
              </div>
            </section>

            <VerticalConnector />

            {/* 2. Core of Code */}
            <section
              className="rounded-xl border p-5 space-y-4"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    Core of Code
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                    {activeCategoryPrompt ||
                      "Values, beliefs, paradigms, and principles governing how you move."}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={onOpenManageCategories}
                    className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-secondary)",
                    }}
                    title="Manage Core of Code categories"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Categories</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAddCard(
                        activeCategoryId === "all" ? undefined : activeCategoryId,
                      )
                    }
                    className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Card</span>
                  </button>
                </div>
              </div>

              {/* Category Filter Switcher */}
              <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setActiveCategoryId("all")}
                  className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      activeCategoryId === "all"
                        ? "var(--bg-elevated)"
                        : "transparent",
                    color:
                      activeCategoryId === "all"
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                    boxShadow:
                      activeCategoryId === "all" ? "var(--shadow-card)" : "none",
                  }}
                >
                  All <span className="tabular-nums opacity-70">{compass.coreCards.length}</span>
                </button>
                {compass.categories.map((cat) => {
                  const count = cardCountByCategory.get(cat.id) ?? 0;
                  const active = activeCategoryId === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategoryId(cat.id)}
                      className="h-7 px-2.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                        color: active ? "var(--text-primary)" : "var(--text-muted)",
                        boxShadow: active ? "var(--shadow-card)" : "none",
                      }}
                    >
                      {cat.name}{" "}
                      <span className="tabular-nums opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>

              {/* Cards Grid */}
              {visibleCards.length === 0 ? (
                <div
                  className="rounded-lg border border-dashed px-4 py-7 text-center space-y-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                    {activeCategoryPrompt ||
                      "Start capturing the core values, beliefs, paradigms, or principles that define your code."}
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenAddCard(
                        activeCategoryId === "all" ? undefined : activeCategoryId,
                      )
                    }
                    className="text-xs font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    + Add your first card
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {visibleCards.map((card) => {
                    const cat = categoryById.get(card.categoryId);
                    const validNotesCount = card.linkedNoteIds.filter((id) =>
                      noteById.has(id),
                    ).length;
                    const active = isSelected("code-card", card.id);

                    return (
                      <button
                        key={card.id}
                        type="button"
                        onClick={() =>
                          onSelect({ kind: "code-card", id: card.id })
                        }
                        className="text-left rounded-lg border p-3.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] flex flex-col justify-between gap-2.5"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                        }}
                      >
                        <div className="space-y-1">
                          <div
                            className="text-[11px]"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {cat?.name || "Code"}
                          </div>
                          <div
                            className="text-sm font-semibold leading-snug"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {card.title}
                          </div>
                          {(() => {
                            const richHtml = getCodeCardBodyHtml(card);
                            if (!hasRichContent(richHtml)) return null;
                            return (
                              <div
                                className="mt-2 rounded-lg border px-3 py-2.5 overflow-hidden"
                                style={{
                                  borderColor: "var(--border-subtle)",
                                  backgroundColor: "var(--bg-surface)",
                                }}
                              >
                                <RichContent
                                  html={richHtml}
                                  className="text-xs leading-relaxed pointer-events-none max-h-[11rem] overflow-hidden"
                                  fade
                                />
                              </div>
                            );
                          })()}
                        </div>

                        {(validNotesCount > 0 ||
                          card.linkedFamilyNames.length > 0) && (
                          <div
                            className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {card.linkedFamilyNames.length > 0 && (
                              <span>
                                {card.linkedFamilyNames.slice(0, 2).join(", ")}
                                {card.linkedFamilyNames.length > 2
                                  ? ` +${card.linkedFamilyNames.length - 2}`
                                  : ""}
                              </span>
                            )}
                            {card.linkedFamilyNames.length > 0 &&
                              validNotesCount > 0 && (
                                <span aria-hidden="true">·</span>
                              )}
                            {validNotesCount > 0 && (
                              <span className="inline-flex items-center gap-1">
                                <FileText className="w-3 h-3" />
                                {validNotesCount}{" "}
                                {validNotesCount === 1 ? "note" : "notes"}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>

            <VerticalConnector />

            {/* 3. North Stars: Purpose / Vision / Mission */}
            <section className="space-y-2.5">
              <div className="flex items-baseline justify-between px-1">
                <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                  North Stars
                </h3>
                <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                  Purpose · Vision · Mission
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-stretch">
                {NORTH_STAR_KEYS.map((key) => {
                  const star = compass.northStars[key];
                  const meta = NORTH_STAR_META[key];
                  const active = isSelected("north-star", key);

                  const isPurpose = key === "purpose";
                  const isVision = key === "vision";
                  const isMission = key === "mission";

                  const sections = star.sections ?? [];
                  const totalBullets = countSectionBullets(sections);
                  const sortedPhotos = isVision
                    ? getSortedVisionPhotos(star.visionPhotos)
                    : [];
                  const previewPhotos = sortedPhotos.slice(0, 4);
                  const achievedCount = isVision
                    ? sortedPhotos.filter((p) => p.achieved).length
                    : 0;
                  const missionIsNote = isMission && star.missionMode === "note";

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onSelect({ kind: "north-star", key })}
                      className="group text-left rounded-xl border p-4 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] hover:border-[var(--accent)] flex flex-col justify-between gap-3"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: active
                          ? "var(--accent)"
                          : "var(--border-subtle)",
                      }}
                    >
                      <div className="space-y-2.5 flex-1 min-w-0">
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className="text-xs font-semibold"
                            style={{ color: "var(--accent)" }}
                          >
                            {meta.label}
                          </span>
                          {star.horizon && (
                            <span
                              className="text-[10.5px] truncate"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {star.horizon}
                            </span>
                          )}
                        </div>

                        {/* Purpose Card Body: Section count + compact titles list */}
                        {isPurpose && (
                          sections.length > 0 ? (
                            <div className="space-y-1.5">
                              <div
                                className="text-xs font-medium tabular-nums"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {sections.length}{" "}
                                {sections.length === 1 ? "section" : "sections"}
                                <span
                                  className="font-normal ml-1.5"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  · {totalBullets}{" "}
                                  {totalBullets === 1 ? "bullet" : "bullets"}
                                </span>
                              </div>
                              <ul className="space-y-1">
                                {sections.slice(0, 4).map((sec) => (
                                  <li
                                    key={sec.id}
                                    className="flex items-center gap-1.5 text-xs min-w-0"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    <span
                                      className="w-1 h-1 rounded-full shrink-0"
                                      style={{ backgroundColor: "var(--accent)" }}
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">{sec.title}</span>
                                  </li>
                                ))}
                                {sections.length > 4 && (
                                  <li
                                    className="text-[11px] pl-2.5"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    +{sections.length - 4} more
                                  </li>
                                )}
                              </ul>
                            </div>
                          ) : (
                            <p
                              className="text-xs italic leading-relaxed"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {meta.prompt}
                            </p>
                          )
                        )}

                        {/* Vision Card Body: Mini mosaic strip of up to 4 thumbnails */}
                        {isVision && (
                          previewPhotos.length > 0 ? (
                            <div className="space-y-2">
                              <div
                                className={`grid gap-1.5 rounded-lg overflow-hidden ${
                                  previewPhotos.length === 1
                                    ? "grid-cols-1"
                                    : previewPhotos.length === 2
                                      ? "grid-cols-2"
                                      : "grid-cols-2"
                                }`}
                              >
                                {previewPhotos.map((photo, pIdx) => (
                                  <div
                                    key={photo.id}
                                    className={`relative overflow-hidden rounded-md ${
                                      previewPhotos.length === 3 && pIdx === 0
                                        ? "col-span-2 h-16"
                                        : previewPhotos.length === 1
                                          ? "h-28"
                                          : "h-14"
                                    }`}
                                    style={{ backgroundColor: "var(--bg-canvas)" }}
                                  >
                                    <CompassImage
                                      src={photo.imageUrl}
                                      alt={photo.title || "Vision thumbnail"}
                                      className="w-full h-full object-cover"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          ) : (
                            <p
                              className="text-xs italic leading-relaxed"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {meta.prompt}
                            </p>
                          )
                        )}

                        {/* Mission Card Body: Sections list or rich-page indicator */}
                        {isMission && (
                          missionIsNote ? (
                            <div className="space-y-1">
                              {star.statement.trim() ? (
                                <p
                                  className="text-[13px] font-medium leading-snug line-clamp-2"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {star.statement}
                                </p>
                              ) : null}
                              <p
                                className="text-xs"
                                style={{ color: "var(--text-muted)" }}
                              >
                                {hasRichContent(star.bodyHtml)
                                  ? "Rich Mission page · click to view"
                                  : "Open rich page to write your Mission"}
                              </p>
                            </div>
                          ) : sections.length > 0 ? (
                            <div className="space-y-1.5">
                              <div
                                className="text-xs font-medium tabular-nums"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {sections.length}{" "}
                                {sections.length === 1 ? "section" : "sections"}
                                <span
                                  className="font-normal ml-1.5"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  · {totalBullets}{" "}
                                  {totalBullets === 1 ? "bullet" : "bullets"}
                                </span>
                              </div>
                              <ul className="space-y-1">
                                {sections.slice(0, 3).map((sec) => (
                                  <li
                                    key={sec.id}
                                    className="flex items-center gap-1.5 text-xs min-w-0"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    <span
                                      className="w-1 h-1 rounded-full shrink-0"
                                      style={{ backgroundColor: "var(--accent)" }}
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">{sec.title}</span>
                                  </li>
                                ))}
                                {sections.length > 3 && (
                                  <li
                                    className="text-[11px] pl-2.5"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    +{sections.length - 3} more
                                  </li>
                                )}
                              </ul>
                            </div>
                          ) : star.statement.trim() ? (
                            <p
                              className="text-[13px] leading-relaxed line-clamp-3"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {star.statement}
                            </p>
                          ) : (
                            <p
                              className="text-xs italic leading-relaxed"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {meta.prompt}
                            </p>
                          )
                        )}
                      </div>

                      <div
                        className="text-[11px] tabular-nums flex items-center justify-between gap-2 pt-2 border-t"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-muted)",
                        }}
                      >
                        <span>
                          {isVision
                            ? `${sortedPhotos.length} ${sortedPhotos.length === 1 ? "photo" : "photos"}${achievedCount > 0 ? ` · ${achievedCount} achieved` : ""}`
                            : isPurpose
                              ? "Open sections"
                              : missionIsNote
                                ? "Open page"
                                : "Open Mission"}
                        </span>
                        <ArrowRight
                          className="w-3 h-3 shrink-0 transition-transform group-hover:translate-x-0.5"
                          style={{ color: "var(--accent)" }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <VerticalConnector />

            {/* 4. Systems / Domains (Live from Level-Up Skill Families) */}
            <section
              className="rounded-xl border p-5 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                  Systems / Domains
                </h3>
                <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
                  Live from {families.length} Skill{" "}
                  {families.length === 1 ? "Family" : "Families"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {families.map((fam) => {
                  const stats = familyStats.get(fam) ?? {
                    skills: 0,
                    leveling: 0,
                    active: 0,
                  };
                  return (
                    <div
                      key={fam}
                      className="rounded-lg border p-3 flex flex-col justify-between gap-2.5"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <div>
                        <div
                          className="text-xs font-semibold truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {fam}
                        </div>
                        <div
                          className="text-[11px] mt-1 tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {stats.skills} skills · {stats.leveling} leveling ·{" "}
                          {stats.active} active
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[11px]">
                        <button
                          type="button"
                          onClick={() => onJumpToFamily(fam, "cockpit")}
                          className="hover:underline cursor-pointer font-medium"
                          style={{ color: "var(--accent)" }}
                        >
                          Cockpit
                        </button>
                        <span aria-hidden="true" style={{ color: "var(--text-muted)" }}>
                          ·
                        </span>
                        <button
                          type="button"
                          onClick={() => onJumpToFamily(fam, "skill-tree")}
                          className="hover:underline cursor-pointer font-medium"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          Skill Tree
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <VerticalConnector />

            {/* 5. Goals -> Objectives -> Plans / Strategies (Linked Lists) */}
            <section
              className="rounded-xl border p-5 space-y-3.5"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    Goals → Objectives → Plans
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                    Connected directly to your Kanso Lists — no duplicate checklists.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onSelect({ kind: "strategies" })}
                  className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    borderColor: isSelected("strategies")
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: isSelected("strategies")
                      ? "var(--accent)"
                      : "var(--text-primary)",
                  }}
                >
                  <Link2 className="w-3.5 h-3.5" />
                  <span>Manage Links</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(["goal", "objective", "plan"] as CompassStrategyRole[]).map(
                  (role) => {
                    const roleLinks = strategiesByRole[role];
                    const meta = STRATEGY_ROLE_META[role];
                    return (
                      <div
                        key={role}
                        className="rounded-lg border p-3 space-y-2"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                        }}
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <span
                            className="text-xs font-semibold"
                            style={{ color: "var(--text-primary)" }}
                          >
                            {meta.plural}
                          </span>
                          <span
                            className="text-[11px] tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {roleLinks.length}
                          </span>
                        </div>

                        {roleLinks.length === 0 ? (
                          <p
                            className="text-[11px] italic"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Link a list to anchor {meta.plural.toLowerCase()}.
                          </p>
                        ) : (
                          <div className="space-y-1.5">
                            {roleLinks.map((link) => {
                              const list = listById.get(link.listId);
                              const stats = listStats.get(link.listId) ?? {
                                total: 0,
                                done: 0,
                              };
                              return (
                                <button
                                  key={link.id}
                                  type="button"
                                  onClick={() =>
                                    list
                                      ? onJumpToList(list.id)
                                      : onSelect({ kind: "strategies" })
                                  }
                                  className="w-full text-left px-2.5 py-2 rounded-md border hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                                  style={{
                                    borderColor: "var(--border-subtle)",
                                    backgroundColor: "var(--bg-surface)",
                                  }}
                                >
                                  <div
                                    className="text-xs font-medium truncate"
                                    style={{ color: "var(--text-primary)" }}
                                  >
                                    {list?.title || "Missing list (unlink)"}
                                  </div>
                                  <div
                                    className="text-[10.5px] tabular-nums mt-0.5"
                                    style={{ color: "var(--text-muted)" }}
                                  >
                                    {list
                                      ? `${stats.done}/${stats.total} completed`
                                      : "Removed from Lists"}
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  },
                )}
              </div>
            </section>

            <VerticalConnector />

            {/* 6. Actions -> Outcomes (Container matching Core of Code & Systems) */}
            <section
              className="rounded-xl border p-5 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                    Actions & Outcomes
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                    Live execution and proof pulled from Focus, Timeline, and Achievements.
                  </p>
                </div>
                <span
                  className="text-[11px] tabular-nums"
                  style={{ color: "var(--text-muted)" }}
                >
                  {focusCount + recentLogsCount + achievementsCount} tracked
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {[
                  {
                    label: "Focus Actions",
                    value: focusCount,
                    sub: "Active tasks ready to execute",
                    icon: <Target className="w-4 h-4" style={{ color: "var(--accent)" }} />,
                    onClick: () => onJumpToView("focus"),
                  },
                  {
                    label: "Timeline Logs",
                    value: recentLogsCount,
                    sub: "Events & entries recorded",
                    icon: <ListChecks className="w-4 h-4" style={{ color: "var(--text-secondary)" }} />,
                    onClick: () => onJumpToView("timeline"),
                  },
                  {
                    label: "Outcomes & Proof",
                    value: achievementsCount,
                    sub: "Milestones in Achievements",
                    icon: <Trophy className="w-4 h-4" style={{ color: "var(--evergreen)" }} />,
                    onClick: () => onJumpToView("achievements"),
                  },
                ].map((tile) => (
                  <button
                    key={tile.label}
                    type="button"
                    onClick={tile.onClick}
                    className="text-left rounded-lg border p-3.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
                        {tile.label}
                      </div>
                      <div
                        className="text-2xl font-semibold tabular-nums mt-0.5 leading-tight"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {tile.value}
                      </div>
                      <div className="text-[11px] mt-0.5 truncate" style={{ color: "var(--text-muted)" }}>
                        {tile.sub}
                      </div>
                    </div>
                    <div className="shrink-0">{tile.icon}</div>
                  </button>
                ))}
              </div>
            </section>

            <VerticalConnector />

            {/* 7. Feedback Loop */}
            <section
              className="rounded-xl border p-5 space-y-4"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3
                    className="text-sm font-semibold inline-flex items-center gap-1.5"
                    style={{ color: "var(--text-primary)" }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                    <span>Feedback Loop</span>
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                    Route real outcomes back into EXP, revised plans, or better daily actions.
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className="flex items-center p-0.5 rounded-lg border"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    {(["open", "resolved", "all"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFeedbackFilter(f)}
                        className="h-6.5 px-2 rounded-md text-[11px] font-medium capitalize cursor-pointer"
                        style={{
                          backgroundColor:
                            feedbackFilter === f ? "var(--bg-elevated)" : "transparent",
                          color:
                            feedbackFilter === f
                              ? "var(--text-primary)"
                              : "var(--text-muted)",
                        }}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onOpenLogFeedback}
                    className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Feedback</span>
                  </button>
                </div>
              </div>

              {visibleFeedback.length === 0 ? (
                <div
                  className="rounded-lg border border-dashed px-4 py-7 text-center space-y-2"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                  }}
                >
                  <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                    {feedbackFilter === "open"
                      ? "No open feedback reflections waiting to be integrated."
                      : "No feedback entries in this filter yet."}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenLogFeedback}
                    className="text-xs font-medium hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    + Log a reflection
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {visibleFeedback.map((fb) => {
                    const active = isSelected("feedback", fb.id);
                    const linkedNote = fb.linkedNoteId
                      ? noteById.get(fb.linkedNoteId)
                      : undefined;

                    return (
                      <div
                        key={fb.id}
                        className="rounded-lg border p-3.5 space-y-2.5"
                        style={{
                          backgroundColor: "var(--bg-canvas)",
                          borderColor: active
                            ? "var(--accent)"
                            : "var(--border-subtle)",
                          opacity: fb.resolved ? 0.72 : 1,
                        }}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              onSelect({ kind: "feedback", id: fb.id })
                            }
                            className="text-left min-w-0 flex-1 cursor-pointer group"
                          >
                            <div
                              className="text-sm font-semibold group-hover:underline"
                              style={{ color: "var(--text-primary)" }}
                            >
                              {fb.title}
                            </div>
                            {fb.reflection && (
                              <p
                                className="text-xs leading-relaxed mt-1 line-clamp-2"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {fb.reflection}
                              </p>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => onToggleFeedbackResolved(fb.id)}
                            className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0 hover:bg-[var(--bg-surface-hover)]"
                            style={{
                              borderColor: fb.resolved
                                ? "var(--evergreen)"
                                : "var(--border-subtle)",
                              color: fb.resolved
                                ? "var(--evergreen)"
                                : "var(--text-muted)",
                            }}
                          >
                            <Check className="w-3 h-3" />
                            <span>{fb.resolved ? "Integrated" : "Integrate"}</span>
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] tabular-nums">
                          <span style={{ color: "var(--text-muted)" }}>
                            {fb.createdAt.slice(0, 10)}
                          </span>
                          {fb.routes.map((route) => (
                            <button
                              key={route}
                              type="button"
                              onClick={() =>
                                triggerRouteJump(
                                  route,
                                  fb.targetFamily,
                                  fb.targetListId,
                                )
                              }
                              className="inline-flex items-center gap-1 font-medium hover:underline cursor-pointer"
                              style={{ color: "var(--accent)" }}
                            >
                              {route === "exp-system" ? (
                                <GitBranch className="w-3 h-3" />
                              ) : route === "revise-plan" ? (
                                <ListChecks className="w-3 h-3" />
                              ) : (
                                <Target className="w-3 h-3" />
                              )}
                              <span>{FEEDBACK_ROUTE_META[route].shortLabel}</span>
                            </button>
                          ))}
                          {linkedNote && (
                            <button
                              type="button"
                              onClick={() => onJumpToNote(linkedNote.id)}
                              className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                              style={{ color: "var(--text-secondary)" }}
                            >
                              <FileText className="w-3 h-3" />
                              <span className="truncate max-w-[160px]">
                                {linkedNote.title || "Note"}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};
