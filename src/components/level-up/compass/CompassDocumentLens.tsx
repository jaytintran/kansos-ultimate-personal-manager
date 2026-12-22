import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  FileText,
  Layers,
  LayoutGrid,
  List,
  ListChecks,
  Maximize2,
  Minimize2,
  Plus,
  ScrollText,
  Search,
  Settings2,
  Target,
  Trophy,
  X,
} from "lucide-react";
import type {
  CompassStrategyRole,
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
  onOpenManageCategories?: () => void;
  onOpenLogFeedback: () => void;
  onJumpToNote: (noteId: string) => void;
  onJumpToList: (listId: string) => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToView: (view: "focus" | "timeline" | "achievements" | "lists") => void;
  onCopyMarkdown: (markdown: string) => void;
}

type DocViewMode = "flow" | "focused";
type DocWidthMode = "reading" | "wide";
type CodeLayoutMode = "list" | "grid";
type FeedbackFilter = "open" | "resolved" | "all";

const DOC_VIEW_MODE_KEY = "kanso_compass_doc_view_mode_v1";
const DOC_WIDTH_MODE_KEY = "kanso_compass_doc_width_v1";
const DOC_CODE_LAYOUT_KEY = "kanso_compass_doc_code_layout_v1";

function loadStored<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw && (allowed as readonly string[]).includes(raw)) return raw as T;
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function saveStored(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // ignore storage errors
  }
}

const CHAPTERS = [
  { id: "doc-meaning", num: "01", label: "Meaning", shortLabel: "Meaning" },
  { id: "doc-code", num: "02", label: "Core of Code", shortLabel: "Code" },
  { id: "doc-stars", num: "03", label: "North Stars", shortLabel: "Stars" },
  { id: "doc-systems", num: "04", label: "Systems", shortLabel: "Systems" },
  { id: "doc-strategy", num: "05", label: "Goals & Plans", shortLabel: "Plans" },
  { id: "doc-actions", num: "06", label: "Actions & Outcomes", shortLabel: "Actions" },
  { id: "doc-feedback", num: "07", label: "Feedback Loop", shortLabel: "Feedback" },
] as const;

type ChapterId = (typeof CHAPTERS)[number]["id"];

const STRATEGY_ROLES: CompassStrategyRole[] = ["goal", "objective", "plan"];

// Match exact Core of Code category color tints from CompassMapLens (Light & Dark theme safe)
const CATEGORY_ACCENTS = [
  {
    rail: "var(--accent)",
    soft: "color-mix(in srgb, var(--accent) 9%, var(--bg-surface))",
    text: "var(--accent)",
  },
  {
    rail: "color-mix(in srgb, var(--accent) 55%, var(--text-primary))",
    soft: "color-mix(in srgb, var(--accent) 5%, var(--bg-surface))",
    text: "color-mix(in srgb, var(--accent) 72%, var(--text-primary))",
  },
  {
    rail: "color-mix(in srgb, var(--evergreen) 62%, var(--accent))",
    soft: "color-mix(in srgb, var(--evergreen) 7%, var(--bg-surface))",
    text: "color-mix(in srgb, var(--evergreen) 72%, var(--accent))",
  },
  {
    rail: "color-mix(in srgb, var(--evergreen) 48%, var(--text-secondary))",
    soft: "color-mix(in srgb, var(--evergreen) 5%, var(--bg-surface))",
    text: "var(--evergreen)",
  },
] as const;

function getCategoryAccent(index: number) {
  const safeIdx = ((index % CATEGORY_ACCENTS.length) + CATEGORY_ACCENTS.length) % CATEGORY_ACCENTS.length;
  return CATEGORY_ACCENTS[safeIdx];
}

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
  onOpenManageCategories,
  onOpenLogFeedback,
  onJumpToNote,
  onJumpToList,
  onJumpToFamily,
  onJumpToView,
  onCopyMarkdown,
}) => {
  const [viewMode, setViewMode] = useState<DocViewMode>(() =>
    loadStored(DOC_VIEW_MODE_KEY, ["flow", "focused"], "flow"),
  );
  const [widthMode, setWidthMode] = useState<DocWidthMode>(() =>
    loadStored(DOC_WIDTH_MODE_KEY, ["reading", "wide"], "wide"),
  );
  const [codeLayout, setCodeLayout] = useState<CodeLayoutMode>(() =>
    loadStored(DOC_CODE_LAYOUT_KEY, ["list", "grid"], "grid"),
  );
  const [activeChapterId, setActiveChapterId] = useState<ChapterId>("doc-meaning");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>(
    () => compass.categories[0]?.id ?? "all",
  );
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [editingMeaning, setEditingMeaning] = useState(false);
  const [editingStarKey, setEditingStarKey] = useState<string | null>(null);
  const [feedbackFilter, setFeedbackFilter] = useState<FeedbackFilter>("open");

  const scrollPaneRef = useRef<HTMLDivElement>(null);

  const sortedCategories = useMemo(
    () => [...compass.categories].sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [compass.categories],
  );

  // Keep selected category valid if categories are renamed/deleted
  useEffect(() => {
    if (selectedCategoryId === "all") return;
    if (sortedCategories.some((c) => c.id === selectedCategoryId)) return;
    setSelectedCategoryId(sortedCategories[0]?.id ?? "all");
  }, [sortedCategories, selectedCategoryId]);

  const categoryIndexById = useMemo(() => {
    const map = new Map<string, number>();
    sortedCategories.forEach((cat, idx) => map.set(cat.id, idx));
    return map;
  }, [sortedCategories]);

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

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  // Group Core of Code cards cleanly by category sorted by sortOrder
  const cardsByCategory = useMemo(() => {
    const map = new Map<string, typeof compass.coreCards>();
    for (const cat of sortedCategories) map.set(cat.id, []);
    for (const card of compass.coreCards) {
      const bucket = map.get(card.categoryId);
      if (bucket) {
        bucket.push(card);
      } else {
        const fallbackId = sortedCategories[0]?.id;
        if (fallbackId) {
          if (!map.has(fallbackId)) map.set(fallbackId, []);
          map.get(fallbackId)!.push(card);
        }
      }
    }
    for (const [, list] of map) {
      list.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    }
    return map;
  }, [compass.coreCards, sortedCategories]);

  const matchesCard = (card: LevelUpCompass["coreCards"][number]) => {
    if (!isSearching) return true;
    const catName =
      sortedCategories.find((c) => c.id === card.categoryId)?.name ?? "";
    const plain = stripHtmlToPlainText(getCodeCardBodyHtml(card));
    return (
      card.title.toLowerCase().includes(normalizedQuery) ||
      plain.toLowerCase().includes(normalizedQuery) ||
      catName.toLowerCase().includes(normalizedQuery) ||
      card.linkedFamilyNames.some((f) => f.toLowerCase().includes(normalizedQuery))
    );
  };

  const filteredCodeMatchCountByCat = useMemo(() => {
    const map = new Map<string, number>();
    for (const cat of sortedCategories) {
      const cards = cardsByCategory.get(cat.id) ?? [];
      map.set(
        cat.id,
        isSearching ? cards.filter(matchesCard).length : cards.length,
      );
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortedCategories, cardsByCategory, normalizedQuery, isSearching]);

  const totalCodeMatches = useMemo(
    () =>
      isSearching
        ? compass.coreCards.filter(matchesCard).length
        : compass.coreCards.length,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [compass.coreCards, normalizedQuery, isSearching, sortedCategories],
  );

  const openFeedbackCount = useMemo(
    () => compass.feedbackEntries.filter((f) => !f.resolved).length,
    [compass.feedbackEntries],
  );
  const resolvedFeedbackCount = compass.feedbackEntries.length - openFeedbackCount;

  const visibleFeedback = useMemo(() => {
    return compass.feedbackEntries.filter((fb) => {
      if (feedbackFilter === "open" && fb.resolved) return false;
      if (feedbackFilter === "resolved" && !fb.resolved) return false;
      if (!isSearching) return true;
      const routeLabels = fb.routes
        .map((r) => FEEDBACK_ROUTE_META[r].shortLabel)
        .join(" ")
        .toLowerCase();
      return (
        fb.title.toLowerCase().includes(normalizedQuery) ||
        fb.reflection.toLowerCase().includes(normalizedQuery) ||
        routeLabels.includes(normalizedQuery) ||
        (fb.targetFamily ?? "").toLowerCase().includes(normalizedQuery)
      );
    });
  }, [compass.feedbackEntries, feedbackFilter, isSearching, normalizedQuery]);

  const totalFeedbackMatches = useMemo(() => {
    if (!isSearching) return compass.feedbackEntries.length;
    return compass.feedbackEntries.filter((fb) => {
      const routeLabels = fb.routes
        .map((r) => FEEDBACK_ROUTE_META[r].shortLabel)
        .join(" ")
        .toLowerCase();
      return (
        fb.title.toLowerCase().includes(normalizedQuery) ||
        fb.reflection.toLowerCase().includes(normalizedQuery) ||
        routeLabels.includes(normalizedQuery) ||
        (fb.targetFamily ?? "").toLowerCase().includes(normalizedQuery)
      );
    }).length;
  }, [compass.feedbackEntries, isSearching, normalizedQuery]);

  // Escape closes active card editor cleanly
  useEffect(() => {
    if (!editingCardId && !editingMeaning && !editingStarKey) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEditingCardId(null);
        setEditingMeaning(false);
        setEditingStarKey(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingCardId, editingMeaning, editingStarKey]);

  // Scrollspy in Flow mode only
  useEffect(() => {
    if (viewMode !== "flow") return;
    const root = scrollPaneRef.current;
    if (!root) return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          const nextId = visible[0].target.id as ChapterId;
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
  }, [viewMode]);

  const changeViewMode = (next: DocViewMode) => {
    setViewMode(next);
    saveStored(DOC_VIEW_MODE_KEY, next);
    if (next === "focused") {
      scrollPaneRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const changeWidthMode = (next: DocWidthMode) => {
    setWidthMode(next);
    saveStored(DOC_WIDTH_MODE_KEY, next);
  };

  const changeCodeLayout = (next: CodeLayoutMode) => {
    setCodeLayout(next);
    saveStored(DOC_CODE_LAYOUT_KEY, next);
  };

  const goToChapter = (id: ChapterId) => {
    setActiveChapterId(id);
    if (viewMode === "focused") {
      scrollPaneRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const el = document.getElementById(id);
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const activeChapterIndex = CHAPTERS.findIndex((c) => c.id === activeChapterId);
  const prevChapter = activeChapterIndex > 0 ? CHAPTERS[activeChapterIndex - 1] : null;
  const nextChapter =
    activeChapterIndex >= 0 && activeChapterIndex < CHAPTERS.length - 1
      ? CHAPTERS[activeChapterIndex + 1]
      : null;

  const moveCardWithinCategory = (cardId: string, categoryId: string, delta: -1 | 1) => {
    onUpdateCompass((prev) => {
      const catCards = prev.coreCards
        .filter((c) => c.categoryId === categoryId)
        .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
      const idx = catCards.findIndex((c) => c.id === cardId);
      const targetIdx = idx + delta;
      if (idx < 0 || targetIdx < 0 || targetIdx >= catCards.length) return prev;
      const reordered = [...catCards];
      const [moved] = reordered.splice(idx, 1);
      reordered.splice(targetIdx, 0, moved);
      const orderMap = new Map<string, number>();
      reordered.forEach((c, i) => orderMap.set(c.id, i * 10));
      const now = new Date().toISOString();
      return {
        ...prev,
        coreCards: prev.coreCards.map((c) =>
          orderMap.has(c.id)
            ? { ...c, sortOrder: orderMap.get(c.id)!, updatedAt: now }
            : c,
        ),
      };
    });
  };

  const moveCardToCategory = (cardId: string, nextCategoryId: string) => {
    onUpdateCompass((prev) => {
      const existing = prev.coreCards.find((c) => c.id === cardId);
      if (!existing || existing.categoryId === nextCategoryId) return prev;
      const destMax = prev.coreCards
        .filter((c) => c.categoryId === nextCategoryId)
        .reduce((acc, c) => Math.max(acc, c.sortOrder ?? 0), -10);
      return {
        ...prev,
        coreCards: prev.coreCards.map((c) =>
          c.id === cardId
            ? {
                ...c,
                categoryId: nextCategoryId,
                sortOrder: destMax + 10,
                updatedAt: new Date().toISOString(),
              }
            : c,
        ),
      };
    });
  };

  const chapterCounts: Record<ChapterId, string> = {
    "doc-meaning": `${compass.meaning.linkedNoteIds.length}n`,
    "doc-code": `${totalCodeMatches}`,
    "doc-stars": "3",
    "doc-systems": `${families.length}`,
    "doc-strategy": `${compass.strategyLinks.length}`,
    "doc-actions": `${focusCount + recentLogsCount + achievementsCount}`,
    "doc-feedback": `${isSearching ? totalFeedbackMatches : openFeedbackCount}`,
  };

  const handleCopyMarkdown = () =>
    onCopyMarkdown(
      formatCompassAsMarkdown(compass, families, skills, lists, notes),
    );

  const showSection = (id: ChapterId) => viewMode === "flow" || activeChapterId === id;

  const activeCategoryObj =
    selectedCategoryId === "all"
      ? null
      : sortedCategories.find((c) => c.id === selectedCategoryId) ?? null;

  const displayedCodeCategories = useMemo(() => {
    if (isSearching && selectedCategoryId !== "all") {
      const activeCount = filteredCodeMatchCountByCat.get(selectedCategoryId) ?? 0;
      if (activeCount === 0 && totalCodeMatches > 0) {
        return sortedCategories;
      }
    }
    return selectedCategoryId === "all"
      ? sortedCategories
      : sortedCategories.filter((c) => c.id === selectedCategoryId);
  }, [
    isSearching,
    selectedCategoryId,
    filteredCodeMatchCountByCat,
    totalCodeMatches,
    sortedCategories,
  ]);

  const widthClass = widthMode === "wide" ? "max-w-[1120px]" : "max-w-[74ch]";

  const renderCodeCard = (
    card: LevelUpCompass["coreCards"][number],
    catIdx: number,
    cardIdx: number,
    totalInCat: number,
  ) => {
    const accent = getCategoryAccent(catIdx);
    const isEditing = editingCardId === card.id;
    const bodyHtml = getCodeCardBodyHtml(card);
    const hasHtml = hasRichContent(bodyHtml);
    const plainText = stripHtmlToPlainText(bodyHtml);
    const linkCount = card.linkedNoteIds.length + card.linkedFamilyNames.length;
    const canReorder = !isSearching && totalInCat > 1;

    return (
      <div
        key={card.id}
        className={`rounded-xl border transition-all duration-150 flex flex-col ${
          isEditing ? "md:col-span-2" : ""
        }`}
        style={{
          backgroundColor: isEditing ? "var(--bg-elevated)" : "var(--bg-surface)",
          borderColor: isEditing ? accent.rail : "var(--border-subtle)",
          boxShadow: isEditing
            ? `inset 3px 0 0 ${accent.rail}, var(--shadow-card)`
            : `inset 3px 0 0 ${accent.rail}`,
        }}
      >
        <div className="p-4 sm:p-5 flex-1 flex flex-col gap-2.5">
          {/* Card Header: Auto-wrapping Headline + Quiet Action Row */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              {isEditing ? (
                <AutoWrapTitleField
                  entityKey={`compass-doc-card-title-${card.id}`}
                  value={card.title}
                  onChange={(nextVal) =>
                    onUpdateCompass((prev) => ({
                      ...prev,
                      coreCards: prev.coreCards.map((c) =>
                        c.id === card.id
                          ? { ...c, title: nextVal, updatedAt: new Date().toISOString() }
                          : c,
                      ),
                    }))
                  }
                  placeholder="Write a clear principle or rule…"
                  ariaLabel="Card headline"
                  className="text-base sm:text-[17px] font-semibold leading-snug placeholder:opacity-50"
                  style={{ color: "var(--text-primary)" }}
                />
              ) : (
                <button
                  type="button"
                  onClick={() => setEditingCardId(card.id)}
                  className="w-full text-left text-[15px] sm:text-base font-semibold leading-snug cursor-pointer hover:opacity-80 transition-opacity break-words"
                  style={{ color: "var(--text-primary)" }}
                >
                  {card.title.trim() || "Untitled rule"}
                </button>
              )}
            </div>

            {isEditing && (
              <button
                type="button"
                onClick={() => setEditingCardId(null)}
                className="px-2.5 py-1 rounded-md text-xs font-medium shrink-0 cursor-pointer transition-colors hover:opacity-90"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg)",
                }}
              >
                Done
              </button>
            )}
          </div>

          {/* Seamless Borderless Content Area */}
          {isEditing ? (
            <div className="pt-1">
              <TiptapEditor
                docId={`compass-doc-card-${card.id}`}
                content={bodyHtml}
                variant="borderless"
                minHeight={160}
                allNotes={notes}
                onOpenNote={(noteId) => onJumpToNote(noteId)}
                placeholder="Write the rule, story, or conviction behind this card…"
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
          ) : (
            <button
              type="button"
              onClick={() => setEditingCardId(card.id)}
              className="w-full text-left cursor-pointer flex-1 group rounded-md focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
              aria-label={`Edit ${card.title || "card"}`}
            >
              {hasHtml ? (
                <RichContent
                  html={bodyHtml}
                  fade={
                    plainText.length > 260 ||
                    plainText.split("\n").length > 5 ||
                    /<(h[1-6]|ul|ol|blockquote|pre|table)\b/i.test(bodyHtml)
                  }
                  className="max-h-[9.5rem] overflow-hidden pointer-events-none text-sm"
                />
              ) : plainText.trim() ? (
                <p
                  className="text-sm leading-relaxed whitespace-pre-line line-clamp-5"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {plainText}
                </p>
              ) : (
                <p
                  className="text-sm italic opacity-75 group-hover:opacity-100 transition-opacity"
                  style={{ color: "var(--text-muted)" }}
                >
                  Click to write the conviction behind this rule…
                </p>
              )}
            </button>
          )}
        </div>

        {/* Quiet Card Footer: Links Metadata + Reorder + Quick Category Switcher */}
        <div
          className="px-4 sm:px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: isEditing ? accent.soft : "transparent",
          }}
        >
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
            {card.linkedFamilyNames.length > 0 && (
              <span
                className="truncate max-w-[180px]"
                style={{ color: "var(--text-muted)" }}
              >
                {card.linkedFamilyNames.join(", ")}
              </span>
            )}
            {card.linkedNoteIds.map((nid) => {
              const note = noteById.get(nid);
              if (!note) return null;
              return (
                <button
                  key={nid}
                  type="button"
                  onClick={() => onJumpToNote(nid)}
                  className="inline-flex items-center gap-1 hover:underline cursor-pointer max-w-[150px]"
                  style={{ color: accent.text }}
                >
                  <FileText className="w-3 h-3 shrink-0" />
                  <span className="truncate">{note.title || "Note"}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onSelect({ kind: "code-card", id: card.id })}
              className="hover:underline cursor-pointer tabular-nums"
              style={{ color: linkCount > 0 ? accent.text : "var(--text-muted)" }}
            >
              {linkCount > 0 ? `${linkCount} ${linkCount === 1 ? "link" : "links"}` : "Links"}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {sortedCategories.length > 1 && (
              <select
                aria-label={`Move ${card.title || "card"} to category`}
                value={card.categoryId}
                onChange={(e) => moveCardToCategory(card.id, e.target.value)}
                className="h-6 rounded-md border px-1.5 text-[11px] bg-transparent cursor-pointer focus:outline-none focus:border-[var(--accent)] max-w-[116px]"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: accent.text,
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                {sortedCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}

            {canReorder && (
              <div className="inline-flex items-center gap-0.5">
                <button
                  type="button"
                  disabled={cardIdx === 0}
                  onClick={() => moveCardWithinCategory(card.id, card.categoryId, -1)}
                  title="Move up"
                  aria-label="Move card up"
                  className="p-1 rounded-md cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 disabled:cursor-not-allowed"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={cardIdx === totalInCat - 1}
                  onClick={() => moveCardWithinCategory(card.id, card.categoryId, 1)}
                  title="Move down"
                  aria-label="Move card down"
                  className="p-1 rounded-md cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 disabled:cursor-not-allowed"
                  style={{ color: "var(--text-muted)" }}
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
      {/* Left Pane: Sticky Editorial Chapter Index + Flow/Focused Switch */}
      <aside
        className="lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r flex flex-col min-h-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        {/* Desktop Sidebar Header */}
        <div
          className="px-4 py-4 hidden lg:block space-y-3 border-b"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="space-y-0.5">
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
            <p
              className="text-[11px] tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              Updated {compass.updatedAt.slice(0, 10)}
            </p>
          </div>

          {/* Reading Flow Toggle: All-in-one Flow vs Focused Single Section Canvas */}
          <div
            className="grid grid-cols-2 p-1 rounded-lg border"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
            role="group"
            aria-label="Document reading mode"
          >
            <button
              type="button"
              onClick={() => changeViewMode("flow")}
              className="h-7 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  viewMode === "flow" ? "var(--bg-elevated)" : "transparent",
                color:
                  viewMode === "flow"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                boxShadow: viewMode === "flow" ? "var(--shadow-card)" : "none",
              }}
            >
              <ScrollText className="w-3.5 h-3.5" />
              <span>All Flow</span>
            </button>
            <button
              type="button"
              onClick={() => changeViewMode("focused")}
              className="h-7 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
              style={{
                backgroundColor:
                  viewMode === "focused" ? "var(--bg-elevated)" : "transparent",
                color:
                  viewMode === "focused"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
                boxShadow: viewMode === "focused" ? "var(--shadow-card)" : "none",
              }}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>By Section</span>
            </button>
          </div>
        </div>

        {/* Mobile Compact Mode + Chapter Strip */}
        <div className="flex lg:hidden items-center gap-2 px-3 pt-2.5 pb-1">
          <div
            className="inline-flex p-0.5 rounded-lg border shrink-0"
            style={{
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <button
              type="button"
              onClick={() => changeViewMode("flow")}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor:
                  viewMode === "flow" ? "var(--bg-elevated)" : "transparent",
                color:
                  viewMode === "flow"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
              }}
            >
              Flow
            </button>
            <button
              type="button"
              onClick={() => changeViewMode("focused")}
              className="px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer"
              style={{
                backgroundColor:
                  viewMode === "focused" ? "var(--bg-elevated)" : "transparent",
                color:
                  viewMode === "focused"
                    ? "var(--text-primary)"
                    : "var(--text-secondary)",
              }}
            >
              Section
            </button>
          </div>

          <div className="relative flex-1 min-w-0">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter cards & feedback…"
              aria-label="Filter cards and feedback"
              className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
            {isSearching && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleCopyMarkdown}
            aria-label="Copy as Markdown"
            title="Copy as Markdown"
            className="h-8 w-8 rounded-lg border inline-flex items-center justify-center shrink-0 cursor-pointer"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Chapter Index List */}
        <nav
          aria-label="Compass chapters"
          className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-y-auto px-3 py-2 lg:p-3 flex-1 min-h-0"
        >
          {CHAPTERS.map((ch) => {
            const active = activeChapterId === ch.id;
            const hasSearchHit =
              isSearching &&
              ((ch.id === "doc-code" && totalCodeMatches > 0) ||
                (ch.id === "doc-feedback" && totalFeedbackMatches > 0));
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => goToChapter(ch.id)}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-left shrink-0 lg:shrink lg:w-full cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{
                  backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-secondary)",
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
                    <span className="lg:hidden">{ch.shortLabel}</span>
                    <span className="hidden lg:inline">{ch.label}</span>
                  </span>
                </span>
                <span
                  className="hidden lg:inline text-[10.5px] tabular-nums shrink-0 font-medium"
                  style={{
                    color: hasSearchHit ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  {chapterCounts[ch.id]}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Desktop Sidebar Bottom: Search + Summary + Export */}
        <div
          className="hidden lg:flex flex-col gap-2.5 p-3.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter cards & feedback…"
              aria-label="Filter cards and feedback"
              className="w-full h-8 pl-8 pr-7 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
            {isSearching && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                style={{ color: "var(--text-muted)" }}
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </div>

          <div
            className="text-[11px] tabular-nums flex items-center justify-between"
            style={{ color: "var(--text-muted)" }}
          >
            <span>
              {isSearching
                ? `${totalCodeMatches} code hits`
                : `${compass.coreCards.length} code cards`}
            </span>
            <span>
              {isSearching
                ? `${totalFeedbackMatches} feedback`
                : `${openFeedbackCount} open loops`}
            </span>
          </div>

          <button
            type="button"
            onClick={handleCopyMarkdown}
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

      {/* Right Pane: Spacious Editable Editorial Manifesto */}
      <div
        ref={scrollPaneRef}
        className="flex-1 min-w-0 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-8 lg:px-12 py-7 lg:py-10"
        style={{ backgroundColor: "var(--bg-canvas)" }}
      >
        <article className={`${widthClass} mx-auto pb-24 space-y-12 transition-[max-width] duration-200`}>
          {/* Refined Editorial Masthead with Live Quick Stats & Action Bar */}
          <header
            className="pb-6 border-b space-y-4"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1.5">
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
                <p
                  className="text-xs tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  <span>{compass.coreCards.length} code cards</span>
                  <span aria-hidden="true">·</span>
                  <span>3 North Stars</span>
                  <span aria-hidden="true">·</span>
                  <span>{families.length} systems</span>
                  <span aria-hidden="true">·</span>
                  <span>{openFeedbackCount} open loops</span>
                  <span aria-hidden="true">·</span>
                  <span>Updated {compass.updatedAt.slice(0, 10)}</span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    onOpenAddCard(
                      selectedCategoryId !== "all" ? selectedCategoryId : undefined,
                    )
                  }
                  className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:opacity-90 transition-opacity"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add card</span>
                </button>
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
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log feedback</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    changeWidthMode(widthMode === "wide" ? "reading" : "wide")
                  }
                  title={
                    widthMode === "wide"
                      ? "Switch to focused reading width"
                      : "Expand canvas width"
                  }
                  aria-label="Toggle canvas width"
                  className="hidden md:inline-flex h-8 w-8 rounded-lg border items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-secondary)",
                  }}
                >
                  {widthMode === "wide" ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {isSearching && (
              <div
                className="flex items-center justify-between gap-3 pt-1 text-xs"
                style={{ color: "var(--text-secondary)" }}
              >
                <span>
                  Showing matches for <strong style={{ color: "var(--text-primary)" }}>“{searchQuery.trim()}”</strong>
                  {" · "}
                  <span className="tabular-nums">{totalCodeMatches} code</span>
                  {" · "}
                  <span className="tabular-nums">{totalFeedbackMatches} feedback</span>
                </span>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="hover:underline cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  Clear filter
                </button>
              </div>
            )}
          </header>

          {/* 01 Meaning of Life — Full Inline Note Directly on Canvas */}
          {showSection("doc-meaning") && (() => {
            const meaningBodyHtml =
              compass.meaning.bodyHtml !== undefined &&
              compass.meaning.bodyHtml.length > 0
                ? compass.meaning.bodyHtml
                : compass.meaning.summary.trim()
                  ? `<p>${compass.meaning.summary
                      .trim()
                      .replace(/&/g, "&amp;")
                      .replace(/</g, "&lt;")
                      .replace(/>/g, "&gt;")}</p>`
                  : "";
            const hasHtml = hasRichContent(compass.meaning.bodyHtml);
            const summary = compass.meaning.summary.trim();
            const linkedMeaningNotes = compass.meaning.linkedNoteIds.filter((nid) =>
              noteById.has(nid),
            );

            return (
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
                  <div className="flex items-center gap-3 shrink-0">
                    {!editingMeaning ? (
                      <button
                        type="button"
                        onClick={() => setEditingMeaning(true)}
                        className="text-xs font-medium hover:underline cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Edit inline
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingMeaning(false)}
                        className="px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer hover:opacity-90"
                        style={{
                          backgroundColor: "var(--accent)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        Done
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onSelect({ kind: "meaning" })}
                      className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      <span>
                        {linkedMeaningNotes.length > 0
                          ? `Links (${linkedMeaningNotes.length})`
                          : "Manage links"}
                      </span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div
                  className="rounded-xl border p-5 sm:p-6 space-y-4 transition-colors"
                  style={{
                    backgroundColor: editingMeaning
                      ? "var(--bg-elevated)"
                      : "color-mix(in srgb, var(--accent) 4%, var(--bg-surface))",
                    borderColor: editingMeaning
                      ? "var(--accent)"
                      : "var(--border-subtle)",
                    boxShadow: editingMeaning
                      ? "inset 3px 0 0 var(--accent), var(--shadow-card)"
                      : "inset 3px 0 0 var(--accent)",
                  }}
                >
                  {editingMeaning ? (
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
                      className="text-xl sm:text-2xl font-semibold leading-snug placeholder:opacity-50"
                      style={{ color: "var(--text-primary)" }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setEditingMeaning(true)}
                      className="w-full text-left text-xl sm:text-2xl font-semibold leading-snug cursor-pointer hover:opacity-80 transition-opacity"
                      style={{
                        color: compass.meaning.statement.trim()
                          ? "var(--text-primary)"
                          : "var(--text-muted)",
                      }}
                    >
                      {compass.meaning.statement.trim() ||
                        "Click to write your core Meaning of Life → Happiness headline…"}
                    </button>
                  )}

                  <div
                    className="border-t pt-4"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    {editingMeaning ? (
                      <TiptapEditor
                        docId="compass-doc-meaning-body"
                        content={meaningBodyHtml}
                        variant="borderless"
                        minHeight={220}
                        allNotes={notes}
                        onOpenNote={(noteId) => onJumpToNote(noteId)}
                        placeholder="Write your full Meaning of Life reflection…"
                        onChange={(html) => {
                          const plain = stripHtmlToPlainText(html);
                          onUpdateCompass((prev) => ({
                            ...prev,
                            meaning: {
                              ...prev.meaning,
                              bodyHtml: html,
                              summary: plain.slice(0, 280),
                              updatedAt: new Date().toISOString(),
                            },
                          }));
                        }}
                      />
                    ) : (
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setEditingMeaning(true)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setEditingMeaning(true);
                          }
                        }}
                        title="Click to edit Meaning note inline"
                        aria-label="Edit Meaning of Life note inline"
                        className="w-full text-left cursor-pointer rounded-md focus:outline-none focus-visible:ring-1 focus-visible:ring-[var(--accent)]"
                      >
                        {hasHtml ? (
                          <RichContent
                            html={compass.meaning.bodyHtml || ""}
                            className="pointer-events-none"
                          />
                        ) : summary.length > 0 ? (
                          <p
                            className="text-[15px] leading-relaxed whitespace-pre-line"
                            style={{ color: "var(--text-secondary)" }}
                          >
                            {summary}
                          </p>
                        ) : (
                          <p
                            className="text-sm leading-relaxed italic"
                            style={{ color: "var(--text-muted)" }}
                          >
                            Click to write your Meaning of Life reflection…
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {linkedMeaningNotes.length > 0 && (
                    <div
                      className="flex flex-wrap items-center gap-3 pt-3 border-t text-xs"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      {linkedMeaningNotes.map((nid) => {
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
            );
          })()}

          {/* 02 Core of Code — Revamped Tabbed Editorial Workspace */}
          {showSection("doc-code") && (
            <section id="doc-code" className="space-y-5 scroll-mt-6">
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"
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
                  <span
                    className="text-xs tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {totalCodeMatches} {totalCodeMatches === 1 ? "card" : "cards"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {/* List / Grid Layout Toggle */}
                  <div
                    className="inline-flex items-center p-0.5 rounded-lg border"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    role="group"
                    aria-label="Core of Code card layout"
                  >
                    <button
                      type="button"
                      onClick={() => changeCodeLayout("list")}
                      title="Single-column list"
                      aria-label="List layout"
                      className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor:
                          codeLayout === "list"
                            ? "var(--bg-elevated)"
                            : "transparent",
                        color:
                          codeLayout === "list"
                            ? "var(--text-primary)"
                            : "var(--text-secondary)",
                        boxShadow:
                          codeLayout === "list" ? "var(--shadow-card)" : "none",
                      }}
                    >
                      <List className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">List</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => changeCodeLayout("grid")}
                      title="Two-column grid"
                      aria-label="Grid layout"
                      className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors"
                      style={{
                        backgroundColor:
                          codeLayout === "grid"
                            ? "var(--bg-elevated)"
                            : "transparent",
                        color:
                          codeLayout === "grid"
                            ? "var(--text-primary)"
                            : "var(--text-secondary)",
                        boxShadow:
                          codeLayout === "grid" ? "var(--shadow-card)" : "none",
                      }}
                    >
                      <LayoutGrid className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Grid</span>
                    </button>
                  </div>

                  {onOpenManageCategories && (
                    <button
                      type="button"
                      onClick={onOpenManageCategories}
                      className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>Manage categories</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      onOpenAddCard(
                        selectedCategoryId !== "all" ? selectedCategoryId : undefined,
                      )
                    }
                    className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>
                      {activeCategoryObj ? `Add ${activeCategoryObj.name}` : "Add card"}
                    </span>
                  </button>
                </div>
              </div>

              {/* Segmented Category Pill Tabs */}
              <div
                className="flex flex-wrap items-center gap-1.5 p-1 rounded-xl border w-fit max-w-full"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                }}
                role="tablist"
                aria-label="Core of Code categories"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={selectedCategoryId === "all"}
                  onClick={() => setSelectedCategoryId("all")}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  style={{
                    backgroundColor:
                      selectedCategoryId === "all"
                        ? "var(--bg-elevated)"
                        : "transparent",
                    color:
                      selectedCategoryId === "all"
                        ? "var(--text-primary)"
                        : "var(--text-secondary)",
                    boxShadow:
                      selectedCategoryId === "all" ? "var(--shadow-card)" : "none",
                  }}
                >
                  <span>All</span>
                  <span
                    className="text-[11px] tabular-nums"
                    style={{ color: "var(--text-muted)" }}
                  >
                    {totalCodeMatches}
                  </span>
                </button>

                {sortedCategories.map((cat, idx) => {
                  const active = selectedCategoryId === cat.id;
                  const accent = getCategoryAccent(idx);
                  const count = filteredCodeMatchCountByCat.get(cat.id) ?? 0;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategoryId(cat.id)}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? accent.soft : "transparent",
                        color: active ? "var(--text-primary)" : "var(--text-secondary)",
                        boxShadow: active ? `inset 0 0 0 1px ${accent.rail}` : "none",
                      }}
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: accent.rail }}
                        aria-hidden="true"
                      />
                      <span>{cat.name}</span>
                      <span
                        className="text-[11px] tabular-nums"
                        style={{ color: active ? accent.text : "var(--text-muted)" }}
                      >
                        {count}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Active Category Prompt Subtitle (Single-Category Mode) */}
              {activeCategoryObj && activeCategoryObj.prompt && !isSearching && (
                <p
                  className="text-sm leading-relaxed max-w-[68ch]"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {activeCategoryObj.prompt}
                </p>
              )}

              {/* Category Cards */}
              {isSearching && totalCodeMatches === 0 ? (
                <div
                  className="rounded-xl border border-dashed px-5 py-8 text-center space-y-1.5"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                    No Core of Code cards match “{searchQuery.trim()}”
                  </p>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="text-xs hover:underline cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    Clear search filter
                  </button>
                </div>
              ) : (
                <div className="space-y-8">
                  {displayedCodeCategories.map((cat) => {
                    const catIdx = categoryIndexById.get(cat.id) ?? 0;
                    const accent = getCategoryAccent(catIdx);
                    const allCatCards = cardsByCategory.get(cat.id) ?? [];
                    const visibleCards = isSearching
                      ? allCatCards.filter(matchesCard)
                      : allCatCards;

                    if (isSearching && visibleCards.length === 0) return null;

                    return (
                      <div key={cat.id} className="space-y-3">
                        {/* Show Category Subheader when showing multiple categories (All tab or cross-category search) */}
                        {displayedCodeCategories.length > 1 && (
                          <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
                            <div className="space-y-0.5">
                              <div className="flex items-center gap-2">
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: accent.rail }}
                                  aria-hidden="true"
                                />
                                <h3
                                  className="text-sm font-semibold tracking-tight"
                                  style={{ color: "var(--text-primary)" }}
                                >
                                  {cat.name}
                                </h3>
                                <span
                                  className="text-xs tabular-nums"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {visibleCards.length}
                                </span>
                              </div>
                              {cat.prompt && (
                                <p
                                  className="text-xs pl-4"
                                  style={{ color: "var(--text-muted)" }}
                                >
                                  {cat.prompt}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenAddCard(cat.id)}
                              className="text-[11px] font-medium hover:underline cursor-pointer"
                              style={{ color: accent.text }}
                            >
                              + Add to {cat.name}
                            </button>
                          </div>
                        )}

                        {visibleCards.length === 0 ? (
                          <div
                            className="rounded-xl border border-dashed px-5 py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            style={{
                              borderColor: "var(--border-subtle)",
                              backgroundColor: accent.soft,
                            }}
                          >
                            <div className="space-y-1">
                              <p
                                className="text-sm font-medium"
                                style={{ color: "var(--text-primary)" }}
                              >
                                No {cat.name.toLowerCase()} added yet
                              </p>
                              <p
                                className="text-xs"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                {cat.prompt || `Capture your first ${cat.name.toLowerCase()} card to anchor this layer.`}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={() => onOpenAddCard(cat.id)}
                              className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                              style={{
                                backgroundColor: "var(--bg-elevated)",
                                color: accent.text,
                                boxShadow: `inset 0 0 0 1px ${accent.rail}`,
                              }}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add {cat.name}</span>
                            </button>
                          </div>
                        ) : (
                          <div
                            className={
                              codeLayout === "grid"
                                ? "grid grid-cols-1 md:grid-cols-2 gap-3.5 items-stretch"
                                : "space-y-3"
                            }
                          >
                            {visibleCards.map((card, cardIdx) =>
                              renderCodeCard(
                                card,
                                catIdx,
                                cardIdx,
                                visibleCards.length,
                              ),
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 03 North Stars — Structured Hero Cards with Horizon & Rich Previews */}
          {showSection("doc-stars") && (
            <section id="doc-stars" className="space-y-5 scroll-mt-6">
              <div
                className="flex items-baseline gap-2.5 border-b pb-3"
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

              <div className="space-y-4">
                {NORTH_STAR_KEYS.map((key) => {
                  const star = compass.northStars[key];
                  const meta = NORTH_STAR_META[key];
                  const visionPhotos =
                    key === "vision"
                      ? getSortedVisionPhotos(star.visionPhotos)
                      : [];
                  const sections = star.sections ?? [];
                  const totalBullets = countSectionBullets(sections);
                  const isEditingThisStar = editingStarKey === key;
                  const noteHtml = star.bodyHtml ?? "";
                  const hasNoteBody = hasRichContent(noteHtml);
                  const notePlain = stripHtmlToPlainText(noteHtml);

                  return (
                    <div
                      key={key}
                      className="rounded-xl border p-5 sm:p-6 space-y-4"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                          <h3
                            className="text-sm font-semibold tracking-tight"
                            style={{ color: "var(--accent)" }}
                          >
                            {meta.label}
                          </h3>
                          <span aria-hidden="true" style={{ color: "var(--border-strong)" }}>
                            ·
                          </span>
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
                            aria-label={`${meta.label} time horizon`}
                            className="text-xs bg-transparent border-b border-transparent focus:border-[var(--accent)] focus:outline-none py-0.5 px-1 w-36 rounded-sm"
                            style={{
                              color: "var(--text-secondary)",
                              backgroundColor: star.horizon.trim()
                                ? "color-mix(in srgb, var(--accent) 6%, var(--bg-canvas))"
                                : "transparent",
                            }}
                          />
                        </div>

                        <button
                          type="button"
                          onClick={() => onSelect({ kind: "north-star", key })}
                          className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer shrink-0"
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

                      {/* Click-to-edit Auto-wrapping Statement */}
                      {isEditingThisStar ? (
                        <div className="flex items-start justify-between gap-3">
                          <AutoWrapTitleField
                            entityKey={`compass-doc-star-${key}`}
                            value={star.statement}
                            onChange={(nextVal) =>
                              onUpdateCompass((prev) => ({
                                ...prev,
                                northStars: {
                                  ...prev.northStars,
                                  [key]: {
                                    ...prev.northStars[key],
                                    statement: nextVal,
                                    updatedAt: new Date().toISOString(),
                                  },
                                },
                              }))
                            }
                            placeholder={meta.prompt}
                            ariaLabel={`${meta.label} statement`}
                            className="text-base sm:text-lg font-medium leading-relaxed placeholder:opacity-50"
                            style={{ color: "var(--text-primary)" }}
                          />
                          <button
                            type="button"
                            onClick={() => setEditingStarKey(null)}
                            className="px-2.5 py-1 rounded-md text-xs font-medium shrink-0 cursor-pointer"
                            style={{
                              backgroundColor: "var(--accent)",
                              color: "var(--accent-fg)",
                            }}
                          >
                            Done
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditingStarKey(key)}
                          className="w-full text-left text-base sm:text-lg font-medium leading-relaxed cursor-pointer hover:opacity-80 transition-opacity"
                          style={{
                            color: star.statement.trim()
                              ? "var(--text-primary)"
                              : "var(--text-muted)",
                          }}
                        >
                          {star.statement.trim() || meta.prompt}
                        </button>
                      )}

                      {/* Rich Body Preview for Mission Note Mode */}
                      {key === "mission" &&
                        star.missionMode === "note" &&
                        (hasNoteBody || notePlain.trim()) && (
                          <button
                            type="button"
                            onClick={() => onSelect({ kind: "north-star", key: "mission" })}
                            className="w-full text-left pt-3 border-t cursor-pointer hover:opacity-85 transition-opacity"
                            style={{ borderColor: "var(--border-subtle)" }}
                          >
                            <RichContent
                              html={noteHtml}
                              fade={notePlain.length > 260}
                              className="max-h-[8.5rem] overflow-hidden pointer-events-none text-sm"
                            />
                          </button>
                        )}

                      {/* Purpose / Mission Structured Bullet Preview */}
                      {(key === "purpose" ||
                        (key === "mission" && star.missionMode !== "note")) &&
                        sections.length > 0 && (
                          <div
                            className="pt-4 border-t space-y-3"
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
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                              {sections.map((sec) => (
                                <div key={sec.id} className="space-y-1.5">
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
                          className="pt-4 border-t space-y-2.5"
                          style={{ borderColor: "var(--border-subtle)" }}
                        >
                          <div
                            className="text-[11px] tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {visionPhotos.length}{" "}
                            {visionPhotos.length === 1 ? "photo" : "photos"} ·{" "}
                            {visionPhotos.filter((p) => p.achieved).length} achieved
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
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
                                  className="w-full h-24 object-cover"
                                />
                                <div
                                  className="px-2.5 py-1.5 text-[11px] truncate flex items-center gap-1"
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
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 04 Systems / Domains */}
          {showSection("doc-systems") && (
            <section id="doc-systems" className="space-y-4 scroll-mt-6">
              <div
                className="flex items-baseline gap-2.5 border-b pb-3"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {families.map((fam) => {
                  const famSkills = skills.filter((s) => s.family === fam);
                  const selfIdentityCount = famSkills.filter(
                    (s) => s.status === "self-identity",
                  ).length;
                  const levelingCount = famSkills.filter(
                    (s) => s.status === "leveling-up",
                  ).length;
                  return (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => onJumpToFamily(fam, "skill-tree")}
                      className="rounded-xl border p-4 text-left space-y-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:border-[var(--accent)] transition-colors"
                      style={{
                        backgroundColor: "var(--bg-surface)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-sm font-semibold truncate"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {fam}
                        </span>
                        <ArrowRight
                          className="w-3.5 h-3.5 shrink-0 opacity-60"
                          style={{ color: "var(--text-muted)" }}
                        />
                      </div>
                      <p
                        className="text-xs tabular-nums"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {famSkills.length} {famSkills.length === 1 ? "skill" : "skills"}
                        {levelingCount > 0 ? ` · ${levelingCount} active` : ""}
                        {selfIdentityCount > 0 ? ` · ${selfIdentityCount} mastered` : ""}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* 05 Goals / Objectives / Plans — Grouped with Progress Bars */}
          {showSection("doc-strategy") && (
            <section id="doc-strategy" className="space-y-5 scroll-mt-6">
              <div
                className="flex items-baseline justify-between gap-3 border-b pb-3"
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
                <div className="space-y-6">
                  {STRATEGY_ROLES.map((role) => {
                    const roleLinks = compass.strategyLinks.filter(
                      (l) => l.role === role,
                    );
                    if (roleLinks.length === 0) return null;
                    const meta = STRATEGY_ROLE_META[role];
                    return (
                      <div key={role} className="space-y-2.5">
                        <div className="flex items-baseline gap-2">
                          <h3
                            className="text-xs font-semibold uppercase tracking-wider"
                            style={{ color: "var(--accent)" }}
                          >
                            {meta.plural}
                          </h3>
                          <span
                            className="text-[11px] tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {roleLinks.length}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {roleLinks.map((link) => {
                            const list = listById.get(link.listId);
                            const count = listCountById.get(link.listId) ?? {
                              total: 0,
                              done: 0,
                            };
                            const pct =
                              count.total > 0
                                ? Math.round((count.done / count.total) * 100)
                                : 0;
                            return (
                              <div
                                key={link.id}
                                className="rounded-xl border p-4 space-y-2.5"
                                style={{
                                  backgroundColor: "var(--bg-surface)",
                                  borderColor: "var(--border-subtle)",
                                }}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <button
                                    type="button"
                                    onClick={() => list && onJumpToList(list.id)}
                                    className="text-sm font-semibold text-left hover:underline cursor-pointer min-w-0"
                                    style={{ color: "var(--text-primary)" }}
                                  >
                                    {list?.title || "Missing list"}
                                  </button>
                                  {list && (
                                    <span
                                      className="text-xs tabular-nums shrink-0 font-medium"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {count.done}/{count.total}
                                    </span>
                                  )}
                                </div>

                                {list && (
                                  <div className="space-y-1">
                                    <div
                                      className="h-1.5 w-full rounded-full overflow-hidden"
                                      style={{
                                        backgroundColor:
                                          "color-mix(in srgb, var(--border-subtle) 75%, transparent)",
                                      }}
                                    >
                                      <div
                                        className="h-full rounded-full transition-all duration-300"
                                        style={{
                                          width: `${pct}%`,
                                          backgroundColor:
                                            pct === 100
                                              ? "var(--evergreen)"
                                              : "var(--accent)",
                                        }}
                                      />
                                    </div>
                                    <div
                                      className="text-[11px] tabular-nums"
                                      style={{ color: "var(--text-muted)" }}
                                    >
                                      {pct}% complete
                                    </div>
                                  </div>
                                )}

                                {link.note && (
                                  <p
                                    className="text-xs leading-relaxed"
                                    style={{ color: "var(--text-secondary)" }}
                                  >
                                    {link.note}
                                  </p>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* 06 Actions & Outcomes */}
          {showSection("doc-actions") && (
            <section id="doc-actions" className="space-y-4 scroll-mt-6">
              <div
                className="flex items-baseline gap-2.5 border-b pb-3"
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
                    className="rounded-xl border p-4 text-left flex items-center justify-between gap-2 cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:border-[var(--accent)] transition-colors"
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
          )}

          {/* 07 Feedback Loop — Open/Resolved Filter + Quick Check Toggle + Inline Editable Reflections */}
          {showSection("doc-feedback") && (
            <section id="doc-feedback" className="space-y-4 scroll-mt-6">
              <div
                className="flex flex-wrap items-center justify-between gap-3 border-b pb-3"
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

                <div className="flex flex-wrap items-center gap-2">
                  <div
                    className="inline-flex items-center p-0.5 rounded-lg border"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    role="tablist"
                    aria-label="Filter feedback entries"
                  >
                    {(
                      [
                        { id: "open", label: "Open", count: openFeedbackCount },
                        { id: "resolved", label: "Resolved", count: resolvedFeedbackCount },
                        { id: "all", label: "All", count: compass.feedbackEntries.length },
                      ] as const
                    ).map((tab) => {
                      const active = feedbackFilter === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setFeedbackFilter(tab.id)}
                          className="px-2.5 py-1 rounded-md text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                            color: active ? "var(--text-primary)" : "var(--text-secondary)",
                            boxShadow: active ? "var(--shadow-card)" : "none",
                          }}
                        >
                          <span>{tab.label}</span>
                          <span
                            className="tabular-nums"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {tab.count}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={onOpenLogFeedback}
                    className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:opacity-90"
                    style={{
                      backgroundColor: "var(--accent)",
                      color: "var(--accent-fg)",
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Log reflection</span>
                  </button>
                </div>
              </div>

              {visibleFeedback.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed px-5 py-7 text-center space-y-1"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                  }}
                >
                  <p className="text-sm font-medium" style={{ color: "var(--text-primary)" }}>
                    {isSearching
                      ? `No feedback entries match “${searchQuery.trim()}”`
                      : feedbackFilter === "open"
                        ? "All feedback loops are resolved"
                        : feedbackFilter === "resolved"
                          ? "No resolved reflections yet"
                          : "No feedback entries yet"}
                  </p>
                  <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                    Record lessons that loop back into Systems, Plans, and Actions.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleFeedback.map((fb) => {
                    const linkedNote = fb.linkedNoteId
                      ? noteById.get(fb.linkedNoteId)
                      : null;
                    return (
                      <div
                        key={fb.id}
                        className="rounded-xl border p-4 sm:p-5 space-y-2 transition-opacity"
                        style={{
                          backgroundColor: "var(--bg-surface)",
                          borderColor: "var(--border-subtle)",
                          opacity: fb.resolved ? 0.82 : 1,
                        }}
                      >
                        <div className="flex items-start gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCompass((prev) => ({
                                ...prev,
                                feedbackEntries: prev.feedbackEntries.map((x) =>
                                  x.id === fb.id
                                    ? { ...x, resolved: !x.resolved }
                                    : x,
                                ),
                              }))
                            }
                            aria-label={
                              fb.resolved ? "Mark as open" : "Mark as resolved"
                            }
                            title={
                              fb.resolved ? "Mark as open" : "Mark as resolved"
                            }
                            className="mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                            style={{
                              borderColor: fb.resolved
                                ? "var(--evergreen)"
                                : "var(--border-strong)",
                              backgroundColor: fb.resolved
                                ? "var(--evergreen)"
                                : "transparent",
                              color: fb.resolved
                                ? "var(--accent-fg)"
                                : "transparent",
                            }}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>

                          <div className="flex-1 min-w-0 space-y-1.5">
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
                                  fb.resolved ? "line-through opacity-75" : ""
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
                              className="w-full resize-y bg-transparent text-sm leading-relaxed focus:outline-none placeholder:opacity-50"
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
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* Focused Mode Chapter Pager */}
          {viewMode === "focused" && (
            <nav
              aria-label="Chapter navigation"
              className="pt-6 border-t flex items-center justify-between gap-4"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              {prevChapter ? (
                <button
                  type="button"
                  onClick={() => goToChapter(prevChapter.id)}
                  className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer hover:underline"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>
                    <span
                      className="text-xs font-mono mr-1.5"
                      style={{ color: "var(--text-muted)" }}
                    >
                      {prevChapter.num}
                    </span>
                    {prevChapter.label}
                  </span>
                </button>
              ) : (
                <span />
              )}

              {nextChapter ? (
                <button
                  type="button"
                  onClick={() => goToChapter(nextChapter.id)}
                  className="inline-flex items-center gap-2 text-sm font-medium cursor-pointer hover:underline"
                  style={{ color: "var(--accent)" }}
                >
                  <span>
                    <span className="text-xs font-mono mr-1.5">
                      {nextChapter.num}
                    </span>
                    {nextChapter.label}
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <span />
              )}
            </nav>
          )}
        </article>
      </div>
    </div>
  );
};
