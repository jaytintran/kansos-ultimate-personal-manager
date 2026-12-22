import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpenText,
  ChevronDown,
  ChevronRight,
  FileText,
  GitBranch,
  ListChecks,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import type {
  CompassMissionMode,
  CompassNorthStar,
  CompassPurposeSection,
  Entry,
  ListCollection,
} from "../../../types";
import { NORTH_STAR_META } from "../../../lib/compassUtils";
import { levelUpUid } from "../../../lib/levelUpUtils";
import { TiptapEditor } from "../../TiptapEditor";

interface CompassSectionsPageProps {
  star: CompassNorthStar;
  families: string[];
  lists: ListCollection[];
  notes: Entry[];
  onBack: () => void;
  onUpdate: (patch: Partial<CompassNorthStar>) => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToList: (listId: string) => void;
  onJumpToNote: (noteId: string) => void;
  embedded?: boolean;
}

export const CompassSectionsPage: React.FC<CompassSectionsPageProps> = ({
  star,
  families,
  lists,
  notes,
  onBack,
  onUpdate,
  onJumpToFamily,
  onJumpToList,
  onJumpToNote,
  embedded = false,
}) => {
  const isMission = star.key === "mission";
  const mode: CompassMissionMode = isMission
    ? star.missionMode === "note"
      ? "note"
      : "bullets"
    : "bullets";
  const meta = NORTH_STAR_META[star.key];
  const sections = star.sections ?? [];

  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [addingSection, setAddingSection] = useState(false);
  const [draftBulletBySection, setDraftBulletBySection] = useState<Record<string, string>>({});
  const [focusBulletId, setFocusBulletId] = useState<string | null>(null);
  const [linksOpen, setLinksOpen] = useState(false);
  const [noteQuery, setNoteQuery] = useState("");

  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const listById = useMemo(() => new Map(lists.map((l) => [l.id, l])), [lists]);

  const noteCandidates = useMemo(() => {
    const q = noteQuery.trim().toLowerCase();
    return notes
      .filter((n) => !n.archived)
      .filter((n) => (!q ? true : (n.title || "Untitled Note").toLowerCase().includes(q)));
  }, [notes, noteQuery]);

  const updateSections = (next: CompassPurposeSection[]) => {
    onUpdate({ sections: next, updatedAt: new Date().toISOString() });
  };

  const addSection = () => {
    const title = newSectionTitle.trim() || `Section ${sections.length + 1}`;
    const next: CompassPurposeSection[] = [
      ...sections,
      {
        id: levelUpUid("cps"),
        title,
        bullets: [{ id: levelUpUid("cpb"), text: "" }],
        collapsed: false,
      },
    ];
    updateSections(next);
    setNewSectionTitle("");
    setAddingSection(false);
  };

  const moveSection = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= sections.length) return;
    const next = [...sections];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    updateSections(next);
  };

  const deleteSection = (id: string) => {
    updateSections(sections.filter((s) => s.id !== id));
  };

  const toggleSectionCollapsed = (id: string) => {
    updateSections(
      sections.map((s) => (s.id === id ? { ...s, collapsed: !s.collapsed } : s)),
    );
  };

  const renameSection = (id: string, title: string) => {
    updateSections(sections.map((s) => (s.id === id ? { ...s, title } : s)));
  };

  const addBullet = (sectionId: string) => {
    const text = (draftBulletBySection[sectionId] ?? "").trim();
    if (!text) return;
    updateSections(
      sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              collapsed: false,
              bullets: [...s.bullets, { id: levelUpUid("cpb"), text }],
            }
          : s,
      ),
    );
    setDraftBulletBySection((prev) => ({ ...prev, [sectionId]: "" }));
  };

  const insertBulletAfter = (sectionId: string, bulletIndex: number) => {
    const newId = levelUpUid("cpb");
    updateSections(
      sections.map((s) => {
        if (s.id !== sectionId) return s;
        const nextBullets = [...s.bullets];
        nextBullets.splice(bulletIndex + 1, 0, { id: newId, text: "" });
        return { ...s, collapsed: false, bullets: nextBullets };
      }),
    );
    setFocusBulletId(newId);
  };

  const updateBullet = (sectionId: string, bulletId: string, text: string) => {
    updateSections(
      sections.map((s) =>
        s.id === sectionId
          ? {
              ...s,
              bullets: s.bullets.map((b) =>
                b.id === bulletId ? { ...b, text } : b,
              ),
            }
          : s,
      ),
    );
  };

  const moveBullet = (sectionId: string, bulletIndex: number, delta: -1 | 1) => {
    updateSections(
      sections.map((s) => {
        if (s.id !== sectionId) return s;
        const target = bulletIndex + delta;
        if (target < 0 || target >= s.bullets.length) return s;
        const nextBullets = [...s.bullets];
        const [moved] = nextBullets.splice(bulletIndex, 1);
        nextBullets.splice(target, 0, moved);
        return { ...s, bullets: nextBullets };
      }),
    );
  };

  const deleteBullet = (sectionId: string, bulletId: string) => {
    updateSections(
      sections.map((s) =>
        s.id === sectionId
          ? { ...s, bullets: s.bullets.filter((b) => b.id !== bulletId) }
          : s,
      ),
    );
  };

  const toggleFamily = (fam: string) => {
    const exists = star.linkedFamilyNames.includes(fam);
    const next = exists
      ? star.linkedFamilyNames.filter((f) => f !== fam)
      : [...star.linkedFamilyNames, fam];
    onUpdate({ linkedFamilyNames: next, updatedAt: new Date().toISOString() });
  };

  const toggleList = (listId: string) => {
    const exists = star.linkedListIds.includes(listId);
    const next = exists
      ? star.linkedListIds.filter((id) => id !== listId)
      : [...star.linkedListIds, listId];
    onUpdate({ linkedListIds: next, updatedAt: new Date().toISOString() });
  };

  const toggleNote = (noteId: string) => {
    const exists = star.linkedNoteIds.includes(noteId);
    const next = exists
      ? star.linkedNoteIds.filter((id) => id !== noteId)
      : [...star.linkedNoteIds, noteId];
    onUpdate({ linkedNoteIds: next, updatedAt: new Date().toISOString() });
  };

  const totalBullets = sections.reduce((sum, s) => sum + s.bullets.length, 0);
  const totalLinks =
    star.linkedFamilyNames.length +
    star.linkedListIds.length +
    star.linkedNoteIds.length;

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div
        className={
          embedded
            ? "px-4 py-4 pb-12 space-y-4"
            : "max-w-4xl mx-auto px-4 sm:px-8 py-6 pb-20 space-y-6"
        }
      >
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-8 px-2.5 -ml-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{embedded ? "Back" : "Back to Compass"}</span>
          </button>

          <div className="flex items-center gap-2">
            {isMission && (
              <div
                className="flex items-center p-0.5 rounded-lg border"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({
                      missionMode: "bullets",
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor:
                      mode === "bullets" ? "var(--bg-elevated)" : "transparent",
                    color:
                      mode === "bullets"
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                    boxShadow:
                      mode === "bullets" ? "var(--shadow-card)" : "none",
                  }}
                >
                  <ListChecks className="w-3.5 h-3.5" />
                  <span>Sections</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdate({
                      missionMode: "note",
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="h-7 px-2.5 rounded-md text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor:
                      mode === "note" ? "var(--bg-elevated)" : "transparent",
                    color:
                      mode === "note"
                        ? "var(--text-primary)"
                        : "var(--text-muted)",
                    boxShadow:
                      mode === "note" ? "var(--shadow-card)" : "none",
                  }}
                >
                  <BookOpenText className="w-3.5 h-3.5" />
                  <span>Rich Page</span>
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => setLinksOpen((v) => !v)}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: linksOpen ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: linksOpen ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              <GitBranch className="w-3.5 h-3.5" />
              <span>Links{totalLinks > 0 ? ` (${totalLinks})` : ""}</span>
            </button>
          </div>
        </div>

        {/* Header Card */}
        <header
          className="rounded-xl border p-5 sm:p-6 space-y-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className="text-xs font-semibold uppercase tracking-wider"
              style={{ color: "var(--accent)" }}
            >
              North Star · {meta.label}
            </span>
            <input
              type="text"
              value={star.horizon}
              onChange={(e) =>
                onUpdate({
                  horizon: e.target.value,
                  updatedAt: new Date().toISOString(),
                })
              }
              placeholder={meta.horizonPlaceholder}
              className="text-xs text-right bg-transparent border-b border-transparent focus:border-[var(--accent)] focus:outline-none px-1 py-0.5 w-44"
              style={{ color: "var(--text-muted)" }}
            />
          </div>

          <textarea
            rows={2}
            value={star.statement}
            onChange={(e) =>
              onUpdate({
                statement: e.target.value,
                updatedAt: new Date().toISOString(),
              })
            }
            placeholder={meta.prompt}
            className="w-full resize-none bg-transparent text-xl sm:text-2xl font-semibold leading-snug tracking-tight focus:outline-none placeholder:opacity-50"
            style={{ color: "var(--text-primary)" }}
          />

          {mode === "bullets" && (
            <div className="flex items-center justify-between gap-3 pt-1">
              <span
                className="text-xs tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {sections.length} {sections.length === 1 ? "section" : "sections"} ·{" "}
                {totalBullets} {totalBullets === 1 ? "bullet" : "bullets"}
              </span>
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
                <span>Add Section</span>
              </button>
            </div>
          )}
        </header>

        {/* Optional Cross-View Links Panel */}
        {linksOpen && (
          <section
            className="rounded-xl border p-5 space-y-5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            {/* Families */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Linked Systems / Skill Families
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {families.map((fam) => {
                  const active = star.linkedFamilyNames.includes(fam);
                  return (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => toggleFamily(fam)}
                      className="h-7 px-2.5 rounded-md border text-xs font-medium cursor-pointer transition-colors"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                        backgroundColor: active ? "var(--accent-soft)" : "var(--bg-canvas)",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      {fam}
                    </button>
                  );
                })}
              </div>
              {star.linkedFamilyNames.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {star.linkedFamilyNames.map((fam) => (
                    <button
                      key={fam}
                      type="button"
                      onClick={() => onJumpToFamily(fam, "skill-tree")}
                      className="text-[11px] hover:underline cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      Open {fam} →
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Lists */}
            {lists.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                  Linked Lists
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {lists.map((list) => {
                    const active = star.linkedListIds.includes(list.id);
                    return (
                      <button
                        key={list.id}
                        type="button"
                        onClick={() => toggleList(list.id)}
                        className="h-7 px-2.5 rounded-md border text-xs font-medium cursor-pointer transition-colors"
                        style={{
                          borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                          backgroundColor: active ? "var(--accent-soft)" : "var(--bg-canvas)",
                          color: active ? "var(--accent)" : "var(--text-secondary)",
                        }}
                      >
                        {list.title}
                      </button>
                    );
                  })}
                </div>
                {star.linkedListIds.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {star.linkedListIds.map((lid) => {
                      const l = listById.get(lid);
                      if (!l) return null;
                      return (
                        <button
                          key={lid}
                          type="button"
                          onClick={() => onJumpToList(lid)}
                          className="text-[11px] hover:underline cursor-pointer"
                          style={{ color: "var(--accent)" }}
                        >
                          Open {l.title} →
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Notes */}
            <div className="space-y-2">
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Linked Notes
              </h3>
              {star.linkedNoteIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {star.linkedNoteIds.map((nid) => {
                    const note = noteById.get(nid);
                    return (
                      <div
                        key={nid}
                        className="inline-flex items-center gap-1 h-7 pl-2 pr-1 rounded-md border text-xs"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-primary)",
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => note && onJumpToNote(nid)}
                          className="inline-flex items-center gap-1 cursor-pointer hover:underline"
                          disabled={!note}
                        >
                          <FileText className="w-3 h-3" style={{ color: "var(--accent)" }} />
                          <span className="truncate max-w-[180px]">
                            {note ? note.title || "Untitled Note" : "Missing note"}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleNote(nid)}
                          className="p-0.5 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                          style={{ color: "var(--text-muted)" }}
                          aria-label="Unlink note"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
              <div
                className="flex items-center gap-2 px-3 h-8 rounded-lg border"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <Search className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--text-muted)" }} />
                <input
                  type="text"
                  value={noteQuery}
                  onChange={(e) => setNoteQuery(e.target.value)}
                  placeholder="Search notes to link…"
                  className="flex-1 bg-transparent text-xs focus:outline-none"
                  style={{ color: "var(--text-primary)" }}
                />
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {noteCandidates.slice(0, 16).map((note) => {
                  const active = star.linkedNoteIds.includes(note.id);
                  return (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => toggleNote(note.id)}
                      className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        backgroundColor: active ? "var(--accent-soft)" : "transparent",
                        color: active ? "var(--accent)" : "var(--text-primary)",
                      }}
                    >
                      <span className="truncate">{note.title || "Untitled Note"}</span>
                      <span className="text-[11px] opacity-80">
                        {active ? "Linked" : "Link"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* Mode Body */}
        {mode === "note" && isMission ? (
          <article
            className="rounded-xl border px-5 sm:px-10 py-8 min-h-[340px]"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
          >
            <TiptapEditor
              docId="compass-mission-page"
              content={star.bodyHtml ?? ""}
              variant="borderless"
              minHeight={340}
              allNotes={notes}
              onOpenNote={(noteId) => onJumpToNote(noteId)}
              placeholder="Write your Mission page — Markdown shortcuts (# headings, - lists, [] tasks, > quotes) supported…"
              onChange={(html) =>
                onUpdate({
                  bodyHtml: html,
                  updatedAt: new Date().toISOString(),
                })
              }
            />
          </article>
        ) : (
          <div className="space-y-3">
            {/* Inline New Section Input */}
            {addingSection && (
              <div
                className="rounded-xl border p-4 flex flex-wrap items-center gap-2"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--accent)",
                }}
              >
                <input
                  type="text"
                  autoFocus
                  value={newSectionTitle}
                  onChange={(e) => setNewSectionTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      addSection();
                    } else if (e.key === "Escape") {
                      setAddingSection(false);
                      setNewSectionTitle("");
                    }
                  }}
                  placeholder="Section title (e.g. Craft & Mastery, Family, Freedom)…"
                  className="flex-1 min-w-[200px] h-9 px-3 rounded-lg border text-sm focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                />
                <button
                  type="button"
                  onClick={addSection}
                  className="h-9 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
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
                    setAddingSection(false);
                    setNewSectionTitle("");
                  }}
                  className="h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                >
                  Cancel
                </button>
              </div>
            )}

            {sections.length === 0 && !addingSection ? (
              <div
                className="rounded-xl border border-dashed p-10 text-center space-y-3"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                }}
              >
                <p className="text-sm" style={{ color: "var(--text-secondary)" }}>
                  No sections yet. Break your {meta.label.toLowerCase()} into clear, scannable multi-bullet themes.
                </p>
                <button
                  type="button"
                  onClick={() => setAddingSection(true)}
                  className="h-8 px-3.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add first section</span>
                </button>
              </div>
            ) : (
              sections.map((section, sIdx) => {
                const draftText = draftBulletBySection[section.id] ?? "";
                const collapsed = Boolean(section.collapsed);
                return (
                  <section
                    key={section.id}
                    className="rounded-xl border overflow-hidden"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {/* Section Header */}
                    <div
                      className="px-4 py-3 flex items-center gap-2 border-b"
                      style={{
                        borderColor: collapsed
                          ? "transparent"
                          : "var(--border-subtle)",
                        backgroundColor: "var(--bg-canvas)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSectionCollapsed(section.id)}
                        className="w-6 h-6 rounded flex items-center justify-center shrink-0 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                        style={{ color: "var(--text-muted)" }}
                        aria-label={collapsed ? "Expand section" : "Collapse section"}
                      >
                        {collapsed ? (
                          <ChevronRight className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </button>

                      <input
                        type="text"
                        value={section.title}
                        onChange={(e) => renameSection(section.id, e.target.value)}
                        placeholder="Section title…"
                        className="flex-1 min-w-0 bg-transparent text-sm font-semibold focus:outline-none"
                        style={{ color: "var(--text-primary)" }}
                      />

                      <span
                        className="text-[11px] tabular-nums shrink-0 mr-1"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {section.bullets.length}
                      </span>

                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveSection(sIdx, -1)}
                          disabled={sIdx === 0}
                          className="w-7 h-7 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[var(--bg-surface-hover)]"
                          style={{ color: "var(--text-muted)" }}
                          title="Move section up"
                          aria-label="Move section up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(sIdx, 1)}
                          disabled={sIdx === sections.length - 1}
                          className="w-7 h-7 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed hover:bg-[var(--bg-surface-hover)]"
                          style={{ color: "var(--text-muted)" }}
                          title="Move section down"
                          aria-label="Move section down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteSection(section.id)}
                          className="w-7 h-7 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)]"
                          style={{ color: "var(--text-muted)" }}
                          title="Delete section"
                          aria-label="Delete section"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Section Bullets */}
                    {!collapsed && (
                      <div className="p-4 space-y-2">
                        {section.bullets.map((bullet, bIdx) => (
                          <div
                            key={bullet.id}
                            className="flex items-start gap-2 group"
                          >
                            <span
                              className="w-1.5 h-1.5 rounded-full mt-2.5 shrink-0"
                              style={{ backgroundColor: "var(--accent)" }}
                              aria-hidden="true"
                            />
                            <input
                              type="text"
                              autoFocus={focusBulletId === bullet.id}
                              value={bullet.text}
                              onFocus={() => {
                                if (focusBulletId === bullet.id) setFocusBulletId(null);
                              }}
                              onChange={(e) =>
                                updateBullet(section.id, bullet.id, e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  insertBulletAfter(section.id, bIdx);
                                }
                              }}
                              placeholder="Write a bullet point…"
                              className="flex-1 min-w-0 bg-transparent text-sm leading-relaxed py-0.5 border-b border-transparent focus:border-[var(--border-subtle)] focus:outline-none"
                              style={{ color: "var(--text-primary)" }}
                            />
                            <div className="flex items-center gap-0.5 opacity-60 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity shrink-0">
                              <button
                                type="button"
                                onClick={() => moveBullet(section.id, bIdx, -1)}
                                disabled={bIdx === 0}
                                className="w-6 h-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-surface-hover)]"
                                style={{ color: "var(--text-muted)" }}
                                title="Move bullet up"
                                aria-label="Move bullet up"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => moveBullet(section.id, bIdx, 1)}
                                disabled={bIdx === section.bullets.length - 1}
                                className="w-6 h-6 rounded flex items-center justify-center cursor-pointer disabled:opacity-30 hover:bg-[var(--bg-surface-hover)]"
                                style={{ color: "var(--text-muted)" }}
                                title="Move bullet down"
                                aria-label="Move bullet down"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => deleteBullet(section.id, bullet.id)}
                                className="w-6 h-6 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)]"
                                style={{ color: "var(--text-muted)" }}
                                title="Delete bullet"
                                aria-label="Delete bullet"
                              >
                                <X className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}

                        {/* Add Bullet Row */}
                        <div className="flex items-center gap-2 pt-1.5">
                          <Plus
                            className="w-3.5 h-3.5 shrink-0"
                            style={{ color: "var(--text-muted)" }}
                          />
                          <input
                            type="text"
                            value={draftText}
                            onChange={(e) =>
                              setDraftBulletBySection((prev) => ({
                                ...prev,
                                [section.id]: e.target.value,
                              }))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && draftText.trim()) {
                                e.preventDefault();
                                addBullet(section.id);
                              }
                            }}
                            placeholder="Add bullet and press Enter…"
                            className="flex-1 min-w-0 bg-transparent text-xs py-1 focus:outline-none placeholder:opacity-70"
                            style={{ color: "var(--text-primary)" }}
                          />
                          {draftText.trim() && (
                            <button
                              type="button"
                              onClick={() => addBullet(section.id)}
                              className="h-6 px-2 rounded text-[11px] font-medium cursor-pointer"
                              style={{
                                backgroundColor: "var(--accent)",
                                color: "var(--accent-fg)",
                              }}
                            >
                              Add
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </section>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
