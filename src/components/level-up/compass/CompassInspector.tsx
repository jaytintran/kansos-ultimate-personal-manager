import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Check,
  Compass,
  FileText,
  GitBranch,
  Link2,
  ListChecks,
  Plus,
  RotateCcw,
  Search,
  Target,
  Trash2,
  X,
} from "lucide-react";
import type {
  CompassFeedbackRoute,
  CompassStrategyRole,
  Entry,
  LevelUpCompass,
  ListCollection,
  ListItem,
} from "../../../types";
import {
  FEEDBACK_ROUTE_META,
  getCodeCardBodyHtml,
  NORTH_STAR_META,
  STRATEGY_ROLE_META,
  stripHtmlToPlainText,
} from "../../../lib/compassUtils";
import { levelUpUid } from "../../../lib/levelUpUtils";
import { TiptapEditor } from "../../TiptapEditor";
import type { CompassSelection } from "./CompassTypes";

const ALL_ROUTES: CompassFeedbackRoute[] = [
  "exp-system",
  "revise-plan",
  "revise-action",
];

interface CompassInspectorProps {
  compass: LevelUpCompass;
  selection: CompassSelection;
  families: string[];
  lists: ListCollection[];
  listItems: ListItem[];
  notes: Entry[];
  onClose: () => void;
  onUpdateCompass: (updater: (prev: LevelUpCompass) => LevelUpCompass) => void;
  onJumpToNote: (noteId: string) => void;
  onJumpToList: (listId: string) => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToView: (view: "focus" | "timeline" | "achievements" | "lists") => void;
}

const NoteLinker: React.FC<{
  linkedNoteIds: string[];
  notes: Entry[];
  onToggle: (noteId: string) => void;
  onJump: (noteId: string) => void;
}> = ({ linkedNoteIds, notes, onToggle, onJump }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);

  const candidates = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes
      .filter((n) => !n.archived)
      .filter((n) => {
        if (!q) return true;
        return (n.title || "Untitled Note").toLowerCase().includes(q);
      });
  }, [notes, query]);

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
          Linked Notes
        </h3>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="text-xs font-medium hover:underline cursor-pointer"
          style={{ color: "var(--accent)" }}
        >
          {open ? "Done" : "+ Link note"}
        </button>
      </div>

      {linkedNoteIds.length === 0 && !open ? (
        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
          Link essays or reflections from Notes View.
        </p>
      ) : (
        <div className="space-y-1.5">
          {linkedNoteIds.map((nid) => {
            const note = noteById.get(nid);
            return (
              <div
                key={nid}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                {note ? (
                  <button
                    type="button"
                    onClick={() => onJump(nid)}
                    className="inline-flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
                  >
                    <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />
                    <span className="text-xs font-medium truncate group-hover:underline" style={{ color: "var(--text-primary)" }}>
                      {note.title || "Untitled Note"}
                    </span>
                  </button>
                ) : (
                  <span className="text-xs italic" style={{ color: "var(--text-muted)" }}>
                    Removed note
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onToggle(nid)}
                  className="p-1 rounded hover:text-[var(--danger)] cursor-pointer shrink-0"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Unlink note"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {open && (
        <div
          className="rounded-xl border p-2.5 space-y-2"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-canvas)",
          }}
        >
          <div className="relative">
            <Search
              className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: "var(--text-muted)" }}
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes..."
              className="w-full h-8 pl-8 pr-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
              }}
            />
          </div>
          <div className="max-h-44 overflow-y-auto space-y-0.5">
            {candidates.length === 0 ? (
              <div className="text-xs px-2 py-3 text-center" style={{ color: "var(--text-muted)" }}>
                No matching notes.
              </div>
            ) : (
              candidates.slice(0, 40).map((n) => {
                const checked = linkedNoteIds.includes(n.id);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onToggle(n.id)}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                      {n.title || "Untitled Note"}
                    </span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );
};

const FamilyLinker: React.FC<{
  families: string[];
  linkedFamilyNames: string[];
  onToggle: (family: string) => void;
  onJump: (family: string, target: "skill-tree" | "cockpit") => void;
}> = ({ families, linkedFamilyNames, onToggle, onJump }) => (
  <section className="space-y-2.5">
    <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
      Connected Skill Families
    </h3>
    <div className="space-y-1.5">
      {families.map((fam) => {
        const linked = linkedFamilyNames.includes(fam);
        return (
          <div
            key={fam}
            className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors"
            style={{
              borderColor: linked ? "var(--accent)" : "var(--border-subtle)",
              backgroundColor: linked ? "var(--accent-soft)" : "var(--bg-canvas)",
            }}
          >
            <button
              type="button"
              onClick={() => onToggle(fam)}
              className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer text-xs font-medium"
              style={{ color: linked ? "var(--accent)" : "var(--text-secondary)" }}
            >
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
              <span className="truncate">{fam}</span>
            </button>
            {linked && (
              <button
                type="button"
                onClick={() => onJump(fam, "skill-tree")}
                className="p-1 rounded hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{ color: "var(--accent)" }}
                title={`Open ${fam} in Skill Tree`}
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  </section>
);

export const CompassInspector: React.FC<CompassInspectorProps> = ({
  compass,
  selection,
  families,
  lists,
  listItems,
  notes,
  onClose,
  onUpdateCompass,
  onJumpToNote,
  onJumpToList,
  onJumpToFamily,
  onJumpToView,
}) => {
  const [newListId, setNewListId] = useState("");
  const [newListRole, setNewListRole] = useState<CompassStrategyRole>("goal");
  const [newListNote, setNewListNote] = useState("");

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

  const HeaderShell: React.FC<{
    eyebrow: string;
    title: string;
    rightAction?: React.ReactNode;
  }> = ({ eyebrow, title, rightAction }) => (
    <div
      className="px-5 py-3.5 border-b shrink-0 flex items-start justify-between gap-2"
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: "var(--bg-surface)",
      }}
    >
      <div className="min-w-0">
        <div
          className="text-[11px] font-medium inline-flex items-center gap-1.5"
          style={{ color: "var(--accent)" }}
        >
          <Compass className="w-3.5 h-3.5" />
          <span>{eyebrow}</span>
        </div>
        <h2
          className="text-base font-semibold truncate mt-0.5"
          style={{ color: "var(--text-primary)" }}
        >
          {title}
        </h2>
      </div>
      <div className="flex items-center gap-1 shrink-0">
        {rightAction}
        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer"
          style={{ color: "var(--text-muted)" }}
          aria-label="Close inspector"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );

  // ---- 1. Meaning Anchor ----
  if (selection.kind === "meaning") {
    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden">
        <HeaderShell eyebrow="Anchor" title="Meaning of Life → Happiness" />
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Core Statement
            </span>
            <textarea
              rows={3}
              value={compass.meaning.statement}
              onChange={(e) =>
                onUpdateCompass((prev) => ({
                  ...prev,
                  meaning: {
                    ...prev.meaning,
                    statement: e.target.value,
                    updatedAt: new Date().toISOString(),
                  },
                }))
              }
              placeholder="What does a genuinely meaningful, happy life look like?"
              className="w-full px-3 py-2.5 rounded-xl border text-sm font-medium bg-transparent focus:outline-none focus:border-[var(--accent)] resize-y leading-relaxed"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Supporting Philosophy
            </span>
            <textarea
              rows={5}
              value={compass.meaning.summary}
              onChange={(e) =>
                onUpdateCompass((prev) => ({
                  ...prev,
                  meaning: {
                    ...prev.meaning,
                    summary: e.target.value,
                    updatedAt: new Date().toISOString(),
                  },
                }))
              }
              placeholder="Expand on what fulfillment, peace, joy, and meaning look like for you day to day..."
              className="w-full px-3 py-2.5 rounded-xl border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] resize-y leading-relaxed"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          </label>

          <NoteLinker
            linkedNoteIds={compass.meaning.linkedNoteIds}
            notes={notes}
            onToggle={(noteId) =>
              onUpdateCompass((prev) => ({
                ...prev,
                meaning: {
                  ...prev.meaning,
                  linkedNoteIds: prev.meaning.linkedNoteIds.includes(noteId)
                    ? prev.meaning.linkedNoteIds.filter((id) => id !== noteId)
                    : [...prev.meaning.linkedNoteIds, noteId],
                },
              }))
            }
            onJump={onJumpToNote}
          />
        </div>
      </div>
    );
  }

  // ---- 2. North Star ----
  if (selection.kind === "north-star") {
    const star = compass.northStars[selection.key];
    const meta = NORTH_STAR_META[selection.key];

    const patchStar = (patch: Partial<typeof star>) => {
      onUpdateCompass((prev) => ({
        ...prev,
        northStars: {
          ...prev.northStars,
          [selection.key]: {
            ...prev.northStars[selection.key],
            ...patch,
            updatedAt: new Date().toISOString(),
          },
        },
      }));
    };

    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden">
        <HeaderShell eyebrow="North Star" title={meta.label} />
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          <p className="text-xs leading-relaxed" style={{ color: "var(--text-muted)" }}>
            {meta.prompt}
          </p>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Horizon / Chapter
            </span>
            <input
              type="text"
              value={star.horizon}
              onChange={(e) => patchStar({ horizon: e.target.value })}
              placeholder={meta.horizonPlaceholder}
              className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Statement
            </span>
            <textarea
              rows={5}
              value={star.statement}
              onChange={(e) => patchStar({ statement: e.target.value })}
              placeholder={meta.prompt}
              className="w-full px-3 py-2.5 rounded-xl border text-sm bg-transparent focus:outline-none focus:border-[var(--accent)] resize-y leading-relaxed"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          </label>

          <FamilyLinker
            families={families}
            linkedFamilyNames={star.linkedFamilyNames}
            onToggle={(fam) =>
              patchStar({
                linkedFamilyNames: star.linkedFamilyNames.includes(fam)
                  ? star.linkedFamilyNames.filter((f) => f !== fam)
                  : [...star.linkedFamilyNames, fam],
              })
            }
            onJump={onJumpToFamily}
          />

          <NoteLinker
            linkedNoteIds={star.linkedNoteIds}
            notes={notes}
            onToggle={(nid) =>
              patchStar({
                linkedNoteIds: star.linkedNoteIds.includes(nid)
                  ? star.linkedNoteIds.filter((id) => id !== nid)
                  : [...star.linkedNoteIds, nid],
              })
            }
            onJump={onJumpToNote}
          />
        </div>
      </div>
    );
  }

  // ---- 3. Core of Code Card ----
  if (selection.kind === "code-card") {
    const cardIdx = compass.coreCards.findIndex((c) => c.id === selection.id);
    const card = cardIdx >= 0 ? compass.coreCards[cardIdx] : undefined;
    if (!card) return null;

    const patchCard = (patch: Partial<typeof card>) => {
      onUpdateCompass((prev) => ({
        ...prev,
        coreCards: prev.coreCards.map((c) =>
          c.id === card.id
            ? { ...c, ...patch, updatedAt: new Date().toISOString() }
            : c,
        ),
      }));
    };

    const moveCard = (delta: number) => {
      const target = cardIdx + delta;
      if (target < 0 || target >= compass.coreCards.length) return;
      onUpdateCompass((prev) => {
        const next = [...prev.coreCards];
        const [item] = next.splice(cardIdx, 1);
        next.splice(target, 0, item);
        return {
          ...prev,
          coreCards: next.map((c, idx) => ({ ...c, sortOrder: idx })),
        };
      });
    };

    const deleteCard = () => {
      onUpdateCompass((prev) => ({
        ...prev,
        coreCards: prev.coreCards.filter((c) => c.id !== card.id),
      }));
      onClose();
    };

    const cat = compass.categories.find((c) => c.id === card.categoryId);

    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden">
        <HeaderShell
          eyebrow={`Core of Code · ${cat?.name ?? "Card"}`}
          title={card.title}
          rightAction={
            <>
              <button
                type="button"
                onClick={() => moveCard(-1)}
                disabled={cardIdx === 0}
                className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
                title="Move up"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveCard(1)}
                disabled={cardIdx === compass.coreCards.length - 1}
                className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-30 cursor-pointer"
                style={{ color: "var(--text-secondary)" }}
                title="Move down"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={deleteCard}
                className="w-7 h-7 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
                title="Delete card"
                aria-label="Delete card"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          }
        />

        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Category
            </span>
            <select
              value={card.categoryId}
              onChange={(e) => patchCard({ categoryId: e.target.value })}
              className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            >
              {compass.categories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Statement
            </span>
            <input
              type="text"
              value={card.title}
              onChange={(e) => patchCard({ title: e.target.value })}
              className="w-full h-9 px-3 rounded-lg border text-sm font-medium bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            />
          </label>

          <div className="space-y-1.5">
            <span className="block text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Content
            </span>
            <div
              className="rounded-xl border px-3.5 py-3 transition-colors focus-within:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
              }}
            >
              <TiptapEditor
                docId={`compass-core-card-${card.id}`}
                content={getCodeCardBodyHtml(card)}
                variant="borderless"
                minHeight={220}
                allNotes={notes}
                onOpenNote={(noteId) => onJumpToNote(noteId)}
                placeholder="Write the rule, belief, or mental model — supports headings, lists, checklists, quotes, bold, and [[links]]…"
                onChange={(html) => {
                  const plain = stripHtmlToPlainText(html);
                  patchCard({
                    bodyHtml: html,
                    summary: plain.slice(0, 280),
                  });
                }}
              />
            </div>
          </div>

          <FamilyLinker
            families={families}
            linkedFamilyNames={card.linkedFamilyNames}
            onToggle={(fam) =>
              patchCard({
                linkedFamilyNames: card.linkedFamilyNames.includes(fam)
                  ? card.linkedFamilyNames.filter((f) => f !== fam)
                  : [...card.linkedFamilyNames, fam],
              })
            }
            onJump={onJumpToFamily}
          />

          <NoteLinker
            linkedNoteIds={card.linkedNoteIds}
            notes={notes}
            onToggle={(nid) =>
              patchCard({
                linkedNoteIds: card.linkedNoteIds.includes(nid)
                  ? card.linkedNoteIds.filter((id) => id !== nid)
                  : [...card.linkedNoteIds, nid],
              })
            }
            onJump={onJumpToNote}
          />
        </div>
      </div>
    );
  }

  // ---- 4. Goals / Objectives / Plans List Links ----
  if (selection.kind === "strategies") {
    const addLink = () => {
      if (!newListId) return;
      onUpdateCompass((prev) => ({
        ...prev,
        strategyLinks: [
          ...prev.strategyLinks,
          {
            id: levelUpUid("cstr"),
            listId: newListId,
            role: newListRole,
            note: newListNote.trim() || null,
            createdAt: new Date().toISOString(),
          },
        ],
      }));
      setNewListId("");
      setNewListNote("");
    };

    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden">
        <HeaderShell
          eyebrow="Strategy Layer"
          title="Goals → Objectives → Plans"
        />
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
          {/* Add New Link */}
          <div
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <div className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
              Link Existing Kanso List
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={newListId}
                onChange={(e) => setNewListId(e.target.value)}
                className="h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">Select a list...</option>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>{l.title || "Untitled List"}</option>
                ))}
              </select>
              <select
                value={newListRole}
                onChange={(e) => setNewListRole(e.target.value as CompassStrategyRole)}
                className="h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-surface)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="goal">Goal</option>
                <option value="objective">Objective</option>
                <option value="plan">Plan / Strategy</option>
              </select>
            </div>
            <input
              type="text"
              value={newListNote}
              onChange={(e) => setNewListNote(e.target.value)}
              placeholder="Optional note on how this connects..."
              className="w-full h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
              }}
            />
            <button
              type="button"
              onClick={addLink}
              disabled={!newListId}
              className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Link List</span>
            </button>
          </div>

          {/* Existing Links */}
          <div className="space-y-2">
            {compass.strategyLinks.length === 0 ? (
              <p className="text-xs italic text-center py-4" style={{ color: "var(--text-muted)" }}>
                No lists linked yet. Connect your existing Goal, Objective, or Plan lists above.
              </p>
            ) : (
              compass.strategyLinks.map((link) => {
                const list = listById.get(link.listId);
                const stats = listStats.get(link.listId) ?? { total: 0, done: 0 };
                return (
                  <div
                    key={link.id}
                    className="rounded-xl border p-3 space-y-2"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => list && onJumpToList(list.id)}
                          disabled={!list}
                          className="text-xs font-semibold hover:underline cursor-pointer disabled:cursor-default text-left truncate block"
                          style={{ color: list ? "var(--text-primary)" : "var(--text-muted)" }}
                        >
                          {list?.title || "Removed List"}
                        </button>
                        <div className="text-[11px] tabular-nums mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {STRATEGY_ROLE_META[link.role].label}
                          {list ? ` · ${stats.done}/${stats.total} completed` : " · no longer exists"}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateCompass((prev) => ({
                            ...prev,
                            strategyLinks: prev.strategyLinks.filter((s) => s.id !== link.id),
                          }))
                        }
                        className="p-1 rounded hover:text-[var(--danger)] cursor-pointer shrink-0"
                        style={{ color: "var(--text-muted)" }}
                        aria-label="Remove list link"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <select
                      value={link.role}
                      onChange={(e) =>
                        onUpdateCompass((prev) => ({
                          ...prev,
                          strategyLinks: prev.strategyLinks.map((s) =>
                            s.id === link.id
                              ? { ...s, role: e.target.value as CompassStrategyRole }
                              : s,
                          ),
                        }))
                      }
                      className="h-7.5 px-2 rounded-md border text-[11px] focus:outline-none"
                      style={{
                        borderColor: "var(--border-subtle)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <option value="goal">Goal</option>
                      <option value="objective">Objective</option>
                      <option value="plan">Plan / Strategy</option>
                    </select>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---- 5. Feedback Entry ----
  const fb = compass.feedbackEntries.find((f) => f.id === selection.id);
  if (!fb) return null;

  const patchFb = (patch: Partial<typeof fb>) => {
    onUpdateCompass((prev) => ({
      ...prev,
      feedbackEntries: prev.feedbackEntries.map((item) =>
        item.id === fb.id ? { ...item, ...patch } : item,
      ),
    }));
  };

  const toggleRoute = (route: CompassFeedbackRoute) => {
    patchFb({
      routes: fb.routes.includes(route)
        ? fb.routes.filter((r) => r !== route)
        : [...fb.routes, route],
    });
  };

  const deleteFb = () => {
    onUpdateCompass((prev) => ({
      ...prev,
      feedbackEntries: prev.feedbackEntries.filter((item) => item.id !== fb.id),
    }));
    onClose();
  };

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden">
      <HeaderShell
        eyebrow={`Feedback · ${fb.createdAt.slice(0, 10)}`}
        title={fb.title}
        rightAction={
          <button
            type="button"
            onClick={deleteFb}
            className="w-8 h-8 rounded-lg flex items-center justify-center hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            title="Delete feedback entry"
            aria-label="Delete feedback entry"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        }
      />

      {/* Sticky quick status action bar */}
      <div
        className="px-5 py-2.5 border-b shrink-0 flex items-center justify-between gap-2"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface-subtle)",
        }}
      >
        <button
          type="button"
          onClick={() => patchFb({ resolved: !fb.resolved })}
          className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
          style={{
            borderColor: fb.resolved ? "var(--evergreen)" : "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
            color: fb.resolved ? "var(--evergreen)" : "var(--text-primary)",
          }}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{fb.resolved ? "Integrated" : "Mark Integrated"}</span>
        </button>

        <span className="text-[11px] inline-flex items-center gap-1" style={{ color: "var(--text-muted)" }}>
          <RotateCcw className="w-3 h-3" />
          <span>{fb.routes.length} return paths</span>
        </span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-5">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
            Headline
          </span>
          <input
            type="text"
            value={fb.title}
            onChange={(e) => patchFb({ title: e.target.value })}
            className="w-full h-9 px-3 rounded-lg border text-sm font-medium bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
          />
        </label>

        <label className="block space-y-1.5">
          <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
            Reflection
          </span>
          <textarea
            rows={4}
            value={fb.reflection}
            onChange={(e) => patchFb({ reflection: e.target.value })}
            className="w-full px-3 py-2.5 rounded-xl border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] resize-y leading-relaxed"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
              color: "var(--text-primary)",
            }}
          />
        </label>

        <section className="space-y-2">
          <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
            Return Paths
          </h3>
          <div className="space-y-1.5">
            {ALL_ROUTES.map((route) => {
              const active = fb.routes.includes(route);
              const meta = FEEDBACK_ROUTE_META[route];
              return (
                <div
                  key={route}
                  className="rounded-xl border p-2.5 flex items-center justify-between gap-2"
                  style={{
                    borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    backgroundColor: active ? "var(--accent-soft)" : "var(--bg-canvas)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleRoute(route)}
                    className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer text-xs font-medium"
                    style={{ color: active ? "var(--accent)" : "var(--text-secondary)" }}
                  >
                    <span
                      className="w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--border-strong)",
                        backgroundColor: active ? "var(--accent)" : "transparent",
                        color: "var(--accent-fg)",
                      }}
                    >
                      {active && <Check className="w-2.5 h-2.5" />}
                    </span>
                    <span className="truncate">{meta.label}</span>
                  </button>
                  {active && (
                    <button
                      type="button"
                      onClick={() => {
                        if (route === "exp-system") {
                          onJumpToFamily(fb.targetFamily || families[0], "skill-tree");
                        } else if (route === "revise-plan") {
                          if (fb.targetListId && listById.has(fb.targetListId)) {
                            onJumpToList(fb.targetListId);
                          } else {
                            onJumpToView("lists");
                          }
                        } else {
                          onJumpToView("focus");
                        }
                      }}
                      className="h-6.5 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer shrink-0"
                      style={{
                        borderColor: "var(--accent)",
                        backgroundColor: "var(--bg-surface)",
                        color: "var(--accent)",
                      }}
                    >
                      {route === "exp-system" ? (
                        <GitBranch className="w-3 h-3" />
                      ) : route === "revise-plan" ? (
                        <ListChecks className="w-3 h-3" />
                      ) : (
                        <Target className="w-3 h-3" />
                      )}
                      <span>Open</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              Target Family
            </span>
            <select
              value={fb.targetFamily ?? ""}
              onChange={(e) => patchFb({ targetFamily: e.target.value || null })}
              className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">None</option>
              {families.map((fam) => (
                <option key={fam} value={fam}>{fam}</option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
              Target List
            </span>
            <select
              value={fb.targetListId ?? ""}
              onChange={(e) => patchFb({ targetListId: e.target.value || null })}
              className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">None</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>{l.title || "Untitled List"}</option>
              ))}
            </select>
          </label>
        </div>

        <label className="block space-y-1">
          <span className="text-[11px] font-medium" style={{ color: "var(--text-muted)" }}>
            Linked Reflection Note
          </span>
          <div className="flex items-center gap-2">
            <select
              value={fb.linkedNoteId ?? ""}
              onChange={(e) => patchFb({ linkedNoteId: e.target.value || null })}
              className="flex-1 h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">No linked note</option>
              {notes.filter((n) => !n.archived).map((n) => (
                <option key={n.id} value={n.id}>{n.title || "Untitled Note"}</option>
              ))}
            </select>
            {fb.linkedNoteId && (
              <button
                type="button"
                onClick={() => onJumpToNote(fb.linkedNoteId!)}
                className="h-9 w-9 rounded-lg border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)] shrink-0"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--accent)",
                }}
                title="Open linked note"
              >
                <Link2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </label>
      </div>
    </div>
  );
};
