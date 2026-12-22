import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  FileText,
  ListChecks,
  Plus,
  Target,
  Trophy,
} from "lucide-react";
import type {
  Entry,
  LevelUpCompass,
  LevelUpSkillNode,
  ListCollection,
  ListItem,
} from "../../../types";
import {
  countSectionBullets,
  FEEDBACK_ROUTE_META,
  formatCompassAsMarkdown,
  getCodeCardBodyHtml,
  getSortedVisionPhotos,
  hasRichContent,
  NORTH_STAR_KEYS,
  NORTH_STAR_META,
  STRATEGY_ROLE_META,
  stripHtmlToPlainText,
} from "../../../lib/compassUtils";
import { CompassImage } from "./CompassImage";
import { AutoWrapTitleField } from "../../ui/AutoWrapTitleField";
import { RichContent } from "../../RichContent";
import { TiptapEditor } from "../../TiptapEditor";
import type { CompassSelection } from "./CompassTypes";

interface CompassDocumentLensProps {
  compass: LevelUpCompass;
  families: string[];
  skills: LevelUpSkillNode[];
  lists: ListCollection[];
  listItems: ListItem[];
  notes: Entry[];
  focusCount: number;
  recentLogsCount: number;
  achievementsCount: number;
  onSelect: (sel: CompassSelection) => void;
  onUpdateCompass: (updater: (prev: LevelUpCompass) => LevelUpCompass) => void;
  onOpenAddCard: (categoryId?: string) => void;
  onOpenLogFeedback: () => void;
  onJumpToNote: (noteId: string) => void;
  onJumpToList: (listId: string) => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToView: (view: "focus" | "timeline" | "achievements" | "lists") => void;
  onCopyMarkdown: (markdown: string) => void;
}

const CHAPTERS = [
  { id: "doc-meaning", num: "01", label: "Meaning" },
  { id: "doc-code", num: "02", label: "Core of Code" },
  { id: "doc-stars", num: "03", label: "North Stars" },
  { id: "doc-systems", num: "04", label: "Systems" },
  { id: "doc-strategy", num: "05", label: "Goals & Plans" },
  { id: "doc-actions", num: "06", label: "Actions & Outcomes" },
  { id: "doc-feedback", num: "07", label: "Feedback Loop" },
] as const;

export const CompassDocumentLens: React.FC<CompassDocumentLensProps> = ({
  compass,
  families,
  skills,
  lists,
  listItems,
  notes,
  focusCount,
  recentLogsCount,
  achievementsCount,
  onSelect,
  onUpdateCompass,
  onOpenAddCard,
  onOpenLogFeedback,
  onJumpToNote,
  onJumpToList,
  onJumpToFamily,
  onJumpToView,
  onCopyMarkdown,
}) => {
  const [activeChapterId, setActiveChapterId] = useState<string>("doc-meaning");
  const scrollPaneRef = useRef<HTMLDivElement>(null);

  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const listById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const listCountById = useMemo(() => {
    const map = new Map<string, { total: number; done: number }>();
    for (const item of listItems) {
      const cur = map.get(item.listId) ?? { total: 0, done: 0 };
      cur.total += 1;
      if (item.status === "done") cur.done += 1;
      map.set(item.listId, cur);
    }
    return map;
  }, [listItems]);

  useEffect(() => {
    const root = scrollPaneRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          const nextId = visible[0].target.id;
          setActiveChapterId((prev) => (prev === nextId ? prev : nextId));
        }
      },
      { root, rootMargin: "-10% 0px -65% 0px", threshold: 0.05 },
    );
    for (const ch of CHAPTERS) {
      const el = document.getElementById(ch.id);
      if (el) observer.observe(el);
    }
    return () => observer.disconnect();
  }, []);

  const scrollTo = (id: string) => {
    setActiveChapterId(id);
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const chapterCounts: Record<string, string> = {
    "doc-meaning": `${compass.meaning.linkedNoteIds.length}n`,
    "doc-code": `${compass.coreCards.length}`,
    "doc-stars": "3",
    "doc-systems": `${families.length}`,
    "doc-strategy": `${compass.strategyLinks.length}`,
    "doc-actions": `${focusCount + recentLogsCount + achievementsCount}`,
    "doc-feedback": `${compass.feedbackEntries.length}`,
  };

  const openFeedbackCount = compass.feedbackEntries.filter(
    (f) => !f.resolved,
  ).length;

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Left Pane: Sticky Editorial Chapter Index */}
      <aside
        className="lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r flex flex-col min-h-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        <div className="px-4 py-4 hidden lg:block space-y-1 border-b" style={{ borderColor: "var(--border-subtle)" }}>
          <div
            className="text-[11px] font-semibold uppercase tracking-widest"
            style={{ color: "var(--accent)" }}
          >
            Manifesto
          </div>
          <div
            className="text-base font-semibold tracking-tight"
            style={{ color: "var(--text-primary)" }}
          >
            Life Compass
          </div>
          <p className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
            Updated {compass.updatedAt.slice(0, 10)} · Inline editable
          </p>
        </div>

        {/* Chapter Index List */}
        <nav
          aria-label="Compass chapters"
          className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto px-3 py-2.5 lg:p-3 flex-1 min-h-0"
        >
          {CHAPTERS.map((ch) => {
            const active = activeChapterId === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => scrollTo(ch.id)}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left shrink-0 lg:shrink lg:w-full cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: active
                    ? "var(--bg-elevated)"
                    : "transparent",
                  color: active
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                  boxShadow: active ? "var(--shadow-card)" : "none",
                }}
              >
                <span className="inline-flex items-center gap-2 min-w-0">
                  <span
                    className="text-[10.5px] font-mono tabular-nums shrink-0"
                    style={{
                      color: active ? "var(--accent)" : "var(--text-muted)",
                    }}
                  >
                    {ch.num}
                  </span>
                  <span className="text-xs font-medium truncate">
                    {ch.label}
                  </span>
                </span>
                <span
                  className="hidden lg:inline text-[10.5px] tabular-nums shrink-0"
                  style={{ color: "var(--text-muted)" }}
                >
                  {chapterCounts[ch.id]}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Bottom Summary & Export */}
        <div
          className="hidden lg:flex flex-col gap-2.5 p-3.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="text-[11px] tabular-nums flex items-center justify-between"
            style={{ color: "var(--text-muted)" }}
          >
            <span>{compass.coreCards.length} code cards</span>
            <span>{openFeedbackCount} open loops</span>
          </div>
          <button
            type="button"
            onClick={() =>
              onCopyMarkdown(
                formatCompassAsMarkdown(
                  compass,
                  families,
                  skills,
                  lists,
                  notes,
                ),
              )
            }
            className="h-8 w-full rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copy as Markdown</span>
          </button>
        </div>
      </aside>

      {/* Right Pane: Spacious Editable Editorial Reading Manifesto */}
      <div
        ref={scrollPaneRef}
        className="flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-10 lg:px-14 py-8 lg:py-10"
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        <article className="max-w-[74ch] mx-auto pb-24 space-y-12">
          {/* Editorial Masthead */}
          <header
            className="pb-6 border-b space-y-2"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div
              className="text-[11px] font-semibold uppercase tracking-widest"
              style={{ color: "var(--accent)" }}
            >
              Personal Philosophy Manifesto
            </div>
            <h1
              className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight"
              style={{ color: "var(--text-primary)" }}
            >
              Life Compass
            </h1>
            <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
              Click any statement below to edit inline, or open full pages for rich notes, bullet sections, and your Vision gallery.
            </p>
          </header>

          {/* 01 Meaning of Life */}
          <section id="doc-meaning" className="space-y-4 scroll-mt-6">
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5">
                <span
                  className="text-xs font-mono tabular-nums"
                  style={{ color: "var(--accent)" }}
                >
                  01
                </span>
                <h2
                  className="text-xl font-semibold tracking-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  Meaning of Life → Happiness
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelect({ kind: "meaning" })}
                className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
                style={{ color: "var(--accent)" }}
              >
                <span>Open rich page</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div
              className="rounded-xl border px-5 py-4 space-y-3"
              style={{
                backgroundColor: "var(--bg-surface)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <AutoWrapTitleField
                entityKey="compass-meaning-statement"
                value={compass.meaning.statement}
                onChange={(nextVal) =>
                  onUpdateCompass((prev) => ({
                    ...prev,
                    meaning: {
                      ...prev.meaning,
                      statement: nextVal,
                      updatedAt: new Date().toISOString(),
                    },
                  }))
                }
                placeholder="Write your core Meaning of Life → Happiness headline…"
                ariaLabel="Meaning of Life headline"
                className="text-lg sm:text-xl font-medium leading-snug placeholder:opacity-50"
                style={{ color: "var(--text-primary)" }}
              />

              <div
                className="border-t pt-3"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                {(() => {
                  const hasHtml = hasRichContent(compass.meaning.bodyHtml);
                  const plain = stripHtmlToPlainText(compass.meaning.bodyHtml);
                  const summary = compass.meaning.summary.trim();
                  const shouldFade =
                    plain.length > 260 ||
                    plain.split("\n").length > 5 ||
                    /<(h[1-6]|ul|ol|blockquote|pre|table)\b/i.test(
                      compass.meaning.bodyHtml || "",
                    );

                  return (
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => onSelect({ kind: "meaning" })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          onSelect({ kind: "meaning" });
                        }
                      }}
                      title="Open full Meaning page"
                      aria-label="Open full Meaning of Life page"
                      className="w-full text-left cursor-pointer transition-opacity duration-150 hover:opacity-80 focus:outline-none focus-visible:opacity-80"
                    >
                      {hasHtml ? (
                        <RichContent
                          html={compass.meaning.bodyHtml || ""}
                          fade={shouldFade}
                          className="max-h-[8.75rem] overflow-hidden pointer-events-none"
                        />
                      ) : summary.length > 0 ? (
                        <p
                          className="text-sm leading-relaxed whitespace-pre-line line-clamp-5"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          {summary}
                        </p>
                      ) : (
                        <p
                          className="text-sm leading-relaxed italic"
                          style={{ color: "var(--text-muted)" }}
                        >
                          Begin writing your Meaning of Life reflection…
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              {compass.meaning.linkedNoteIds.some((nid) => noteById.has(nid)) && (
                <div
                  className="flex flex-wrap items-center gap-3 pt-3 border-t text-xs"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  {compass.meaning.linkedNoteIds.map((nid) => {
                    const note = noteById.get(nid);
                    if (!note) return null;
                    return (
                      <button
                        key={nid}
                        type="button"
                        onClick={() => onJumpToNote(nid)}
                        className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        <FileText className="w-3 h-3" />
                        <span>{note.title || "Untitled Note"}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </section>

          {/* 02 Core of Code */}
          <section id="doc-code" className="space-y-6 scroll-mt-6">
            <div
              className="flex items-baseline justify-between gap-3 border-b pb-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-baseline gap-2.5">
                <span
                  className="text-xs font-mono tabular-nums"
                  style={{ color: "var(--accent)" }}
                >
                  02
                </span>
                <h2
                  className="text-xl font-semibold tracking-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  Core of Code
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onOpenAddCard()}
                className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
                style={{ color: "var(--accent)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add card</span>
              </button>
            </div>

            {compass.categories.map((cat) => {
              const cards = compass.coreCards.filter(
                (c) => c.categoryId === cat.id,
              );
              return (
                <div key={cat.id} className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3
                      className="text-sm font-semibold tracking-tight"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {cat.name}
                      <span
                        className="ml-2 text-xs font-normal tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {cards.length}
                      </span>
                    </h3>
                    <button
                      type="button"
                      onClick={() => onOpenAddCard(cat.id)}
                      className="text-[11px] hover:underline cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      + Add to {cat.name}
                    </button>
                  </div>

                  {cards.length === 0 ? (
                    <p
                      className="text-xs italic pl-3 border-l-2 py-1"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {cat.prompt || `No ${cat.name.toLowerCase()} written yet.`}
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {cards.map((card) => (
                        <div
                          key={card.id}
                          className="rounded-xl border p-4 space-y-1.5"
                          style={{
                            backgroundColor: "var(--bg-surface)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <input
                              type="text"
                              value={card.title}
                              onChange={(e) =>
                                onUpdateCompass((prev) => ({
                                  ...prev,
                                  coreCards: prev.coreCards.map((c) =>
                                    c.id === card.id
                                      ? {
                                          ...c,
                                          title: e.target.value,
                                          updatedAt: new Date().toISOString(),
                                        }
                                      : c,
                                  ),
                                }))
                              }
                              className="flex-1 min-w-0 bg-transparent text-[15px] font-semibold focus:outline-none"
                              style={{ color: "var(--text-primary)" }}
                            />
                            <button
                              type="button"
                              onClick={() =>
                                onSelect({ kind: "code-card", id: card.id })
                              }
                              className="text-[11px] shrink-0 hover:underline cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              Links
                            </button>
                          </div>
                          <div
                            className="rounded-lg border px-3.5 py-2.5 mt-1 transition-colors focus-within:border-[var(--accent)]"
                            style={{
                              borderColor: "var(--border-subtle)",
                              backgroundColor: "var(--bg-canvas)",
                            }}
                          >
                            <TiptapEditor
                              docId={`compass-doc-card-${card.id}`}
                              content={getCodeCardBodyHtml(card)}
                              variant="borderless"
                              minHeight={140}
                              allNotes={notes}
                              onOpenNote={(noteId) => onJumpToNote(noteId)}
                              placeholder="Write the rule or conviction behind this card…"
                              onChange={(html) => {
                                const plain = stripHtmlToPlainText(html);
                                onUpdateCompass((prev) => ({
                                  ...prev,
                                  coreCards: prev.coreCards.map((c) =>
                                    c.id === card.id
                                      ? {
                                          ...c,
                                          bodyHtml: html,
                                          summary: plain.slice(0, 280),
                                          updatedAt: new Date().toISOString(),
                                        }
                                      : c,
                                  ),
                                }));
                              }}
                            />
                          </div>
                          {(card.linkedFamilyNames.length > 0 ||
                            card.linkedNoteIds.length > 0) && (
                            <div
                              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] pt-1"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {card.linkedFamilyNames.length > 0 && (
                                <span>{card.linkedFamilyNames.join(", ")}</span>
                              )}
                              {card.linkedNoteIds.map((nid) => {
                                const note = noteById.get(nid);
                                if (!note) return null;
                                return (
                                  <button
                                    key={nid}
                                    type="button"
                                    onClick={() => onJumpToNote(nid)}
                                    className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                                    style={{ color: "var(--accent)" }}
                                  >
                                    <FileText className="w-3 h-3" />
                                    <span>{note.title || "Note"}</span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {/* 03 North Stars */}
          <section id="doc-stars" className="space-y-6 scroll-mt-6">
            <div
              className="flex items-baseline gap-2.5 border-b pb-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span
                className="text-xs font-mono tabular-nums"
                style={{ color: "var(--accent)" }}
              >
                03
              </span>
              <h2
                className="text-xl font-semibold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                North Stars
              </h2>
            </div>

            {NORTH_STAR_KEYS.map((key) => {
              const star = compass.northStars[key];
              const meta = NORTH_STAR_META[key];
              const visionPhotos =
                key === "vision"
                  ? getSortedVisionPhotos(star.visionPhotos)
                  : [];
              const sections = star.sections ?? [];
              const totalBullets = countSectionBullets(sections);

              return (
                <div
                  key={key}
                  className="rounded-xl border p-5 space-y-3"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3
                        className="text-sm font-semibold"
                        style={{ color: "var(--accent)" }}
                      >
                        {meta.label}
                      </h3>
                      <input
                        type="text"
                        value={star.horizon}
                        onChange={(e) =>
                          onUpdateCompass((prev) => ({
                            ...prev,
                            northStars: {
                              ...prev.northStars,
                              [key]: {
                                ...prev.northStars[key],
                                horizon: e.target.value,
                                updatedAt: new Date().toISOString(),
                              },
                            },
                          }))
                        }
                        placeholder={meta.horizonPlaceholder}
                        className="text-xs bg-transparent border-b border-transparent focus:border-[var(--accent)] focus:outline-none px-1 w-36"
                        style={{ color: "var(--text-muted)" }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelect({ kind: "north-star", key })}
                      className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      <span>
                        {key === "vision"
                          ? "Open gallery"
                          : key === "mission" && star.missionMode === "note"
                            ? "Open rich page"
                            : "Edit sections"}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Inline Editable Statement */}
                  <textarea
                    rows={2}
                    value={star.statement}
                    onChange={(e) =>
                      onUpdateCompass((prev) => ({
                        ...prev,
                        northStars: {
                          ...prev.northStars,
                          [key]: {
                            ...prev.northStars[key],
                            statement: e.target.value,
                            updatedAt: new Date().toISOString(),
                          },
                        },
                      }))
                    }
                    placeholder={meta.prompt}
                    className="w-full resize-none bg-transparent text-[15px] leading-relaxed focus:outline-none placeholder:opacity-50"
                    style={{ color: "var(--text-primary)" }}
                  />

                  {/* Purpose / Mission Bullet Summary */}
                  {(key === "purpose" ||
                    (key === "mission" && star.missionMode !== "note")) &&
                    sections.length > 0 && (
                      <div
                        className="pt-3 border-t space-y-3"
                        style={{ borderColor: "var(--border-subtle)" }}
                      >
                        <div
                          className="text-[11px] tabular-nums"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {sections.length}{" "}
                          {sections.length === 1 ? "section" : "sections"} ·{" "}
                          {totalBullets}{" "}
                          {totalBullets === 1 ? "bullet" : "bullets"}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {sections.map((sec) => (
                            <div key={sec.id} className="space-y-1">
                              <div
                                className="text-xs font-semibold"
                                style={{ color: "var(--text-primary)" }}
                              >
                                {sec.title}
                              </div>
                              <ul
                                className="space-y-1 pl-4 list-disc text-xs leading-relaxed"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {sec.bullets
                                  .filter((b) => b.text.trim())
                                  .map((b) => (
                                    <li key={b.id}>{b.text}</li>
                                  ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                  {/* Vision Thumbnail Strip */}
                  {key === "vision" && visionPhotos.length > 0 && (
                    <div
                      className="pt-3 border-t grid grid-cols-2 sm:grid-cols-4 gap-2"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {visionPhotos.slice(0, 8).map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() =>
                            onSelect({ kind: "north-star", key: "vision" })
                          }
                          className="rounded-lg border overflow-hidden text-left cursor-pointer hover:border-[var(--accent)] transition-colors"
                          style={{
                            borderColor: "var(--border-subtle)",
                            backgroundColor: "var(--bg-canvas)",
                          }}
                        >
                          <CompassImage
                            src={p.imageUrl}
                            alt={p.title || "Vision"}
                            className="w-full h-20 object-cover"
                          />
                          <div
                            className="px-2 py-1 text-[11px] truncate flex items-center gap-1"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {p.achieved && (
                              <Check
                                className="w-3 h-3 shrink-0"
                                style={{ color: "var(--evergreen)" }}
                              />
                            )}
                            <span className="truncate">
                              {p.title || "Untitled"}
                            </span>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>

          {/* 04 Systems / Domains */}
          <section id="doc-systems" className="space-y-4 scroll-mt-6">
            <div
              className="flex items-baseline gap-2.5 border-b pb-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span
                className="text-xs font-mono tabular-nums"
                style={{ color: "var(--accent)" }}
              >
                04
              </span>
              <h2
                className="text-xl font-semibold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                Systems / Domains
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {families.map((fam) => {
                const count = skills.filter((s) => s.family === fam).length;
                return (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => onJumpToFamily(fam, "skill-tree")}
                    className="rounded-xl border px-4 py-3 text-left flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:border-[var(--accent)] transition-colors"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    <span
                      className="text-sm font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {fam}
                    </span>
                    <span
                      className="text-xs tabular-nums shrink-0"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {count} {count === 1 ? "skill" : "skills"}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* 05 Goals / Objectives / Plans */}
          <section id="doc-strategy" className="space-y-4 scroll-mt-6">
            <div
              className="flex items-baseline justify-between gap-3 border-b pb-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-baseline gap-2.5">
                <span
                  className="text-xs font-mono tabular-nums"
                  style={{ color: "var(--accent)" }}
                >
                  05
                </span>
                <h2
                  className="text-xl font-semibold tracking-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  Goals → Objectives → Plans
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onSelect({ kind: "strategies" })}
                className="text-xs font-medium hover:underline cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                Manage links
              </button>
            </div>

            {compass.strategyLinks.length === 0 ? (
              <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                No Lists linked yet. Connect your Goal, Objective, and Plan lists here.
              </p>
            ) : (
              <div className="space-y-2">
                {compass.strategyLinks.map((link) => {
                  const list = listById.get(link.listId);
                  const count = listCountById.get(link.listId) ?? {
                    total: 0,
                    done: 0,
                  };
                  return (
                    <div
                      key={link.id}
                      className="rounded-xl border px-4 py-3 flex items-baseline justify-between gap-3"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="min-w-0">
                        <span
                          className="text-[11px] font-semibold mr-2"
                          style={{ color: "var(--accent)" }}
                        >
                          {STRATEGY_ROLE_META[link.role].label}
                        </span>
                        <button
                          type="button"
                          onClick={() => list && onJumpToList(list.id)}
                          className="text-sm font-medium hover:underline cursor-pointer"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {list?.title || "Missing list"}
                        </button>
                        {link.note && (
                          <p
                            className="text-xs mt-1"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {link.note}
                          </p>
                        )}
                      </div>
                      {list && (
                        <span
                          className="text-xs tabular-nums shrink-0"
                          style={{ color: "var(--text-muted)" }}
                        >
                          {count.done}/{count.total}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* 06 Actions & Outcomes */}
          <section id="doc-actions" className="space-y-4 scroll-mt-6">
            <div
              className="flex items-baseline gap-2.5 border-b pb-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span
                className="text-xs font-mono tabular-nums"
                style={{ color: "var(--accent)" }}
              >
                06
              </span>
              <h2
                className="text-xl font-semibold tracking-tight"
                style={{ color: "var(--text-primary)" }}
              >
                Actions & Outcomes
              </h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                {
                  label: "Focus Actions",
                  value: focusCount,
                  icon: (
                    <Target
                      className="w-4 h-4"
                      style={{ color: "var(--accent)" }}
                    />
                  ),
                  onClick: () => onJumpToView("focus"),
                },
                {
                  label: "Timeline Logs",
                  value: recentLogsCount,
                  icon: (
                    <ListChecks
                      className="w-4 h-4"
                      style={{ color: "var(--text-secondary)" }}
                    />
                  ),
                  onClick: () => onJumpToView("timeline"),
                },
                {
                  label: "Outcomes & Proof",
                  value: achievementsCount,
                  icon: (
                    <Trophy
                      className="w-4 h-4"
                      style={{ color: "var(--evergreen)" }}
                    />
                  ),
                  onClick: () => onJumpToView("achievements"),
                },
              ].map((tile) => (
                <button
                  key={tile.label}
                  type="button"
                  onClick={tile.onClick}
                  className="rounded-xl border p-4 text-left flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)] transition-colors"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  <div>
                    <div
                      className="text-[11px]"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {tile.label}
                    </div>
                    <div
                      className="text-2xl font-semibold tabular-nums mt-0.5"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {tile.value}
                    </div>
                  </div>
                  {tile.icon}
                </button>
              ))}
            </div>
          </section>

          {/* 07 Feedback Loop */}
          <section id="doc-feedback" className="space-y-4 scroll-mt-6">
            <div
              className="flex items-baseline justify-between gap-3 border-b pb-2.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <div className="flex items-baseline gap-2.5">
                <span
                  className="text-xs font-mono tabular-nums"
                  style={{ color: "var(--accent)" }}
                >
                  07
                </span>
                <h2
                  className="text-xl font-semibold tracking-tight"
                  style={{ color: "var(--text-primary)" }}
                >
                  Feedback Loop
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenLogFeedback}
                className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                style={{ color: "var(--accent)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log reflection</span>
              </button>
            </div>

            {compass.feedbackEntries.length === 0 ? (
              <p className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                No feedback entries yet. Record lessons that loop back into Systems, Plans, and Actions.
              </p>
            ) : (
              <div className="space-y-2.5">
                {compass.feedbackEntries.map((fb) => {
                  const linkedNote = fb.linkedNoteId
                    ? noteById.get(fb.linkedNoteId)
                    : null;
                  return (
                    <div
                      key={fb.id}
                      className="rounded-xl border p-4 space-y-1.5"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <input
                          type="text"
                          value={fb.title}
                          onChange={(e) =>
                            onUpdateCompass((prev) => ({
                              ...prev,
                              feedbackEntries: prev.feedbackEntries.map((x) =>
                                x.id === fb.id
                                  ? { ...x, title: e.target.value }
                                  : x,
                              ),
                            }))
                          }
                          className={`flex-1 min-w-0 bg-transparent text-sm font-semibold focus:outline-none ${
                            fb.resolved ? "line-through opacity-70" : ""
                          }`}
                          style={{ color: "var(--text-primary)" }}
                        />
                        <div className="flex items-center gap-2 shrink-0 text-[11px]">
                          <span
                            className="tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {fb.createdAt.slice(0, 10)}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onSelect({ kind: "feedback", id: fb.id })
                            }
                            className="hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            Details
                          </button>
                        </div>
                      </div>

                      <textarea
                        rows={2}
                        value={fb.reflection}
                        onChange={(e) =>
                          onUpdateCompass((prev) => ({
                            ...prev,
                            feedbackEntries: prev.feedbackEntries.map((x) =>
                              x.id === fb.id
                                ? { ...x, reflection: e.target.value }
                                : x,
                            ),
                          }))
                        }
                        placeholder="Write your reflection or takeaway…"
                        className="w-full resize-none bg-transparent text-sm leading-relaxed focus:outline-none placeholder:opacity-50"
                        style={{ color: "var(--text-secondary)" }}
                      />

                      <div
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] pt-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {fb.routes.map((r) => (
                          <span key={r} style={{ color: "var(--accent)" }}>
                            {FEEDBACK_ROUTE_META[r].shortLabel}
                          </span>
                        ))}
                        {linkedNote && (
                          <button
                            type="button"
                            onClick={() => onJumpToNote(linkedNote.id)}
                            className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                            style={{ color: "var(--accent)" }}
                          >
                            <FileText className="w-3 h-3" />
                            <span>{linkedNote.title || "Note"}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </article>
      </div>
    </div>
  );
};
