import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  ChevronLeft,
  ChevronRight,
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
  CompassCodeCategory,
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
import { AutoWrapTitleField } from "../../ui/AutoWrapTitleField";
import { TiptapEditor } from "../../TiptapEditor";
import type { CompassSelection } from "./CompassTypes";

const ALL_ROUTES: CompassFeedbackRoute[] = [
  "exp-system",
  "revise-plan",
  "revise-action",
];

const STRATEGY_ROLES: CompassStrategyRole[] = ["goal", "objective", "plan"];

export interface SiblingNav {
  index: number;
  total: number;
  onPrev?: () => void;
  onNext?: () => void;
}

interface CompassInspectorProps {
  compass: LevelUpCompass;
  selection: CompassSelection;
  families: string[];
  lists: ListCollection[];
  listItems: ListItem[];
  notes: Entry[];
  backLabel?: string;
  onBack?: () => void;
  siblingNav?: SiblingNav;
  onClose: () => void;
  onUpdateCompass: (updater: (prev: LevelUpCompass) => LevelUpCompass) => void;
  onJumpToNote: (noteId: string) => void;
  onJumpToList: (listId: string) => void;
  onJumpToFamily: (family: string, target: "skill-tree" | "cockpit") => void;
  onJumpToView: (view: "focus" | "timeline" | "achievements" | "lists") => void;
}

function getCoreCategoryTint(cat?: CompassCodeCategory): string {
  const key = `${cat?.id ?? ""} ${cat?.name ?? ""}`.toLowerCase();
  if (key.includes("value")) return "var(--accent)";
  if (key.includes("belief")) return "color-mix(in srgb, var(--accent) 55%, var(--text-primary))";
  if (key.includes("paradigm")) return "color-mix(in srgb, var(--evergreen) 60%, var(--accent))";
  if (key.includes("principle")) return "color-mix(in srgb, var(--evergreen) 48%, var(--text-secondary))";
  return "var(--accent)";
}

function getNotePreview(note: Entry): string {
  const raw = note.contentPreview?.trim() || stripHtmlToPlainText(note.content);
  return raw.replace(/\s+/g, " ").trim().slice(0, 96);
}

function formatShortDate(iso?: string): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return null;
  }
}

const EditorialHeader: React.FC<{
  eyebrow: string;
  accentColor?: string;
  backLabel?: string;
  onBack?: () => void;
  siblingNav?: SiblingNav;
  onClose: () => void;
  title?: string;
  children?: React.ReactNode;
}> = ({
  eyebrow,
  accentColor = "var(--accent)",
  backLabel,
  onBack,
  siblingNav,
  onClose,
  title,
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
            <span className="truncate max-w-[130px]">{backLabel || "Back"}</span>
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
          title="Close inspector"
          aria-label="Close inspector"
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
        <span>{eyebrow}</span>
      </div>
      {title && (
        <h2
          className="text-lg font-semibold leading-snug tracking-tight"
          style={{ color: "var(--text-primary)" }}
        >
          {title}
        </h2>
      )}
      {children}
    </div>
  </div>
);

const TabStrip: React.FC<{
  activeTab: "content" | "links";
  onChange: (tab: "content" | "links") => void;
  linksCount: number;
  accentColor?: string;
}> = ({ activeTab, onChange, linksCount, accentColor = "var(--accent)" }) => (
  <div
    className="px-4 border-b shrink-0 flex items-center gap-4"
    style={{ borderColor: "var(--border-subtle)" }}
  >
    {(
      [
        { id: "content", label: "Content" },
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
        return (
          (n.title || "Untitled Note").toLowerCase().includes(q) ||
          getNotePreview(n).toLowerCase().includes(q)
        );
      });
  }, [notes, query]);

  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
            Linked Notes
          </h3>
          {linkedNoteIds.length > 0 && (
            <span
              className="text-[10.5px] tabular-nums"
              style={{ color: "var(--text-muted)" }}
            >
              {linkedNoteIds.length}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
          style={{
            borderColor: open ? "var(--accent)" : "var(--border-subtle)",
            color: open ? "var(--accent)" : "var(--text-secondary)",
            backgroundColor: open ? "var(--accent-soft)" : "var(--bg-canvas)",
          }}
        >
          {open ? (
            <span>Done</span>
          ) : (
            <>
              <Plus className="w-3 h-3" />
              <span>Link note</span>
            </>
          )}
        </button>
      </div>

      {linkedNoteIds.length === 0 && !open ? (
        <div
          className="rounded-xl border border-dashed px-3.5 py-4 text-center text-xs"
          style={{
            borderColor: "var(--border-subtle)",
            color: "var(--text-muted)",
          }}
        >
          Connect reflections or essays from your Notes library.
        </div>
      ) : (
        <div
          className="rounded-xl border divide-y overflow-hidden"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-canvas)",
          }}
        >
          {linkedNoteIds.map((nid) => {
            const note = noteById.get(nid);
            const preview = note ? getNotePreview(note) : "";
            return (
              <div
                key={nid}
                className="flex items-center gap-2.5 px-3 py-2.5 transition-colors hover:bg-[var(--bg-surface-hover)]"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <div
                  className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: note ? "var(--accent-soft)" : "var(--bg-surface-subtle)",
                    color: note ? "var(--accent)" : "var(--text-muted)",
                  }}
                >
                  <FileText className="w-3.5 h-3.5" />
                </div>
                {note ? (
                  <button
                    type="button"
                    onClick={() => onJump(nid)}
                    className="min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <div
                      className="text-xs font-medium truncate"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {note.title || "Untitled Note"}
                    </div>
                    {preview && (
                      <div
                        className="text-[11px] truncate mt-0.5"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {preview}
                      </div>
                    )}
                  </button>
                ) : (
                  <span
                    className="min-w-0 flex-1 text-xs italic"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Removed note
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => onToggle(nid)}
                  className="w-6.5 h-6.5 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                  style={{ color: "var(--text-muted)" }}
                  aria-label="Unlink note"
                  title="Unlink note"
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
          <div className="max-h-48 overflow-y-auto space-y-0.5">
            {candidates.length === 0 ? (
              <div className="text-xs px-2 py-3 text-center" style={{ color: "var(--text-muted)" }}>
                No matching notes.
              </div>
            ) : (
              candidates.slice(0, 40).map((n) => {
                const checked = linkedNoteIds.includes(n.id);
                const preview = getNotePreview(n);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onToggle(n.id)}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium" style={{ color: "var(--text-primary)" }}>
                        {n.title || "Untitled Note"}
                      </div>
                      {preview && (
                        <div className="truncate text-[10.5px] mt-0.5" style={{ color: "var(--text-muted)" }}>
                          {preview}
                        </div>
                      )}
                    </div>
                    <span
                      className="w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center"
                      style={{
                        borderColor: checked ? "var(--accent)" : "var(--border-strong)",
                        backgroundColor: checked ? "var(--accent)" : "transparent",
                        color: "var(--accent-fg)",
                      }}
                    >
                      {checked && <Check className="w-2.5 h-2.5" />}
                    </span>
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
    <div className="flex items-center gap-2">
      <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
        Connected Skill Families
      </h3>
      {linkedFamilyNames.length > 0 && (
        <span className="text-[10.5px] tabular-nums" style={{ color: "var(--text-muted)" }}>
          {linkedFamilyNames.length}
        </span>
      )}
    </div>
    {families.length === 0 ? (
      <p className="text-xs" style={{ color: "var(--text-muted)" }}>
        No skill families created yet.
      </p>
    ) : (
      <div
        className="rounded-xl border divide-y overflow-hidden"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-canvas)",
        }}
      >
        {families.map((fam) => {
          const linked = linkedFamilyNames.includes(fam);
          return (
            <div
              key={fam}
              className="flex items-center justify-between gap-2 px-3 py-2 transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: linked ? "var(--accent-soft)" : undefined,
              }}
            >
              <button
                type="button"
                onClick={() => onToggle(fam)}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer text-xs font-medium"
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
                  className="h-6 px-2 rounded-md text-[10.5px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface)] cursor-pointer shrink-0"
                  style={{ color: "var(--accent)" }}
                  title={`Open ${fam} in Skill Tree`}
                >
                  <span>Open</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    )}
  </section>
);

export const CompassInspector: React.FC<CompassInspectorProps> = ({
  compass,
  selection,
  families,
  lists,
  listItems,
  notes,
  backLabel,
  onBack,
  siblingNav,
  onClose,
  onUpdateCompass,
  onJumpToNote,
  onJumpToList,
  onJumpToFamily,
  onJumpToView,
}) => {
  const [activeTab, setActiveTab] = useState<"content" | "links">("content");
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

  // ---- 1. Meaning Anchor ----
  if (selection.kind === "meaning") {
    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        <EditorialHeader
          eyebrow="Anchor · Meaning → Happiness"
          backLabel={backLabel}
          onBack={onBack}
          siblingNav={siblingNav}
          onClose={onClose}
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
            placeholder="What does a genuinely meaningful, happy life look like?"
            ariaLabel="Meaning of Life statement"
            className="text-xl font-semibold leading-snug tracking-tight placeholder:opacity-50"
            style={{ color: "var(--text-primary)" }}
          />
        </EditorialHeader>

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
          <div
            className="rounded-xl border px-3.5 py-3 transition-colors focus-within:border-[var(--accent)]"
            style={{
              borderColor: "var(--border-subtle)",
              backgroundColor: "var(--bg-canvas)",
            }}
          >
            <TiptapEditor
              docId="compass-inspector-meaning"
              content={compass.meaning.bodyHtml || compass.meaning.summary}
              variant="borderless"
              minHeight={220}
              allNotes={notes}
              onOpenNote={onJumpToNote}
              placeholder="Expand on what fulfillment, peace, joy, and meaning look like day to day…"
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
          </div>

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

    const linksCount = star.linkedFamilyNames.length + star.linkedNoteIds.length;

    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        <EditorialHeader
          eyebrow={`North Star · ${meta.label}`}
          backLabel={backLabel}
          onBack={onBack}
          siblingNav={siblingNav}
          onClose={onClose}
        >
          <AutoWrapTitleField
            entityKey={`compass-north-star-${selection.key}`}
            value={star.statement}
            onChange={(nextVal) => patchStar({ statement: nextVal })}
            placeholder={`Write your ${meta.label.toLowerCase()} statement…`}
            ariaLabel={`${meta.label} statement`}
            className="text-xl font-semibold leading-snug tracking-tight placeholder:opacity-50"
            style={{ color: "var(--text-primary)" }}
          />
        </EditorialHeader>

        <TabStrip activeTab={activeTab} onChange={setActiveTab} linksCount={linksCount} />

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-4">
          {activeTab === "content" ? (
            <>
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
                  placeholder="e.g. Life, 2026–2030, Current Chapter"
                  className="w-full h-9 px-3 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                />
              </label>
            </>
          ) : (
            <div className="space-y-5">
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
          )}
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
      if (onBack) onBack();
      else onClose();
    };

    const cat = compass.categories.find((c) => c.id === card.categoryId);
    const catTint = getCoreCategoryTint(cat);
    const linksCount = card.linkedFamilyNames.length + card.linkedNoteIds.length;
    const updatedLabel = formatShortDate(card.updatedAt);

    return (
      <div className="flex flex-col h-full min-h-0 overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        <EditorialHeader
          eyebrow={`Core of Code · ${cat?.name ?? "Card"}`}
          accentColor={catTint}
          backLabel={backLabel}
          onBack={onBack}
          siblingNav={siblingNav}
          onClose={onClose}
        >
          {/* Category-tinted segmented pills */}
          <div className="flex flex-wrap gap-1 pt-0.5 pb-1">
            {compass.categories.map((c) => {
              const active = c.id === card.categoryId;
              const tint = getCoreCategoryTint(c);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => patchCard({ categoryId: c.id })}
                  className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  style={{
                    borderColor: active ? tint : "var(--border-subtle)",
                    backgroundColor: active
                      ? `color-mix(in srgb, ${tint} 15%, var(--bg-surface))`
                      : "var(--bg-canvas)",
                    color: active ? tint : "var(--text-muted)",
                  }}
                >
                  <span
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                    style={{ backgroundColor: active ? tint : "var(--border-strong)" }}
                  />
                  <span>{c.name}</span>
                </button>
              );
            })}
          </div>

          <AutoWrapTitleField
            entityKey={`compass-core-card-${card.id}`}
            value={card.title}
            onChange={(nextVal) => patchCard({ title: nextVal })}
            placeholder="Write a clear headline or principle…"
            ariaLabel="Core of Code statement"
            className="text-xl font-semibold leading-snug tracking-tight placeholder:opacity-50"
            style={{ color: "var(--text-primary)" }}
          />
        </EditorialHeader>

        <TabStrip
          activeTab={activeTab}
          onChange={setActiveTab}
          linksCount={linksCount}
          accentColor={catTint}
        />

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4">
          {activeTab === "content" ? (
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
                minHeight={240}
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
          ) : (
            <div className="space-y-5">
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
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => moveCard(-1)}
              disabled={cardIdx === 0}
              className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-secondary)",
              }}
              title="Move earlier"
            >
              <ArrowUp className="w-3 h-3" />
              <span className="hidden sm:inline">Up</span>
            </button>
            <button
              type="button"
              onClick={() => moveCard(1)}
              disabled={cardIdx === compass.coreCards.length - 1}
              className="h-7 px-2 rounded-md border text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer disabled:cursor-default"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-secondary)",
              }}
              title="Move later"
            >
              <ArrowDown className="w-3 h-3" />
              <span className="hidden sm:inline">Down</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5 min-w-0">
            {updatedLabel && (
              <span
                className="text-[10.5px] truncate"
                style={{ color: "var(--text-muted)" }}
              >
                Updated {updatedLabel}
              </span>
            )}
            <button
              type="button"
              onClick={deleteCard}
              className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)]"
              style={{ color: "var(--text-muted)" }}
              title="Delete card"
              aria-label="Delete card"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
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
      <div className="flex flex-col h-full min-h-0 overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
        <EditorialHeader
          eyebrow="Strategy Layer"
          title="Goals → Objectives → Plans"
          backLabel={backLabel}
          onBack={onBack}
          siblingNav={siblingNav}
          onClose={onClose}
        />

        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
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
            <select
              value={newListId}
              onChange={(e) => setNewListId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--accent)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-surface)",
                color: "var(--text-primary)",
              }}
            >
              <option value="">Choose a list…</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title || "Untitled List"}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {STRATEGY_ROLES.map((role) => {
                  const active = newListRole === role;
                  return (
                    <button
                      key={role}
                      type="button"
                      onClick={() => setNewListRole(role)}
                      className="h-7 px-2.5 rounded-md border text-[11px] font-medium cursor-pointer"
                      style={{
                        borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                        backgroundColor: active ? "var(--accent-soft)" : "var(--bg-surface)",
                        color: active ? "var(--accent)" : "var(--text-secondary)",
                      }}
                    >
                      {STRATEGY_ROLE_META[role].label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={addLink}
                disabled={!newListId}
                className="h-8 px-3 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
                style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Link</span>
              </button>
            </div>
          </div>

          <div className="space-y-2">
            {compass.strategyLinks.length === 0 ? (
              <div
                className="rounded-xl border border-dashed px-4 py-6 text-center text-xs"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-muted)",
                }}
              >
                No lists linked yet. Connect your existing Goal, Objective, or Plan lists above.
              </div>
            ) : (
              compass.strategyLinks.map((link) => {
                const list = listById.get(link.listId);
                const stats = listStats.get(link.listId) ?? { total: 0, done: 0 };
                return (
                  <div
                    key={link.id}
                    className="rounded-xl border p-3 space-y-2.5"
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
                          {list ? `${stats.done}/${stats.total} completed` : "no longer exists"}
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
                    <div className="flex flex-wrap gap-1">
                      {STRATEGY_ROLES.map((role) => {
                        const active = link.role === role;
                        return (
                          <button
                            key={role}
                            type="button"
                            onClick={() =>
                              onUpdateCompass((prev) => ({
                                ...prev,
                                strategyLinks: prev.strategyLinks.map((s) =>
                                  s.id === link.id ? { ...s, role } : s,
                                ),
                              }))
                            }
                            className="h-6.5 px-2 rounded-md border text-[10.5px] font-medium cursor-pointer"
                            style={{
                              borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                              backgroundColor: active ? "var(--accent-soft)" : "var(--bg-surface)",
                              color: active ? "var(--accent)" : "var(--text-muted)",
                            }}
                          >
                            {STRATEGY_ROLE_META[role].label}
                          </button>
                        );
                      })}
                    </div>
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
        item.id === fb.id ? { ...item, ...patch, updatedAt: new Date().toISOString() } : item,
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
    if (onBack) onBack();
    else onClose();
  };

  const fbLinksCount =
    (fb.targetFamily ? 1 : 0) + (fb.targetListId ? 1 : 0) + (fb.linkedNoteId ? 1 : 0);
  const fbUpdatedLabel = formatShortDate(fb.createdAt);

  return (
    <div className="flex flex-col h-full min-h-0 overflow-hidden" style={{ backgroundColor: "var(--bg-surface)" }}>
      <EditorialHeader
        eyebrow={`Feedback Loop · ${fb.createdAt.slice(0, 10)}`}
        accentColor="var(--evergreen)"
        backLabel={backLabel}
        onBack={onBack}
        siblingNav={siblingNav}
        onClose={onClose}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 pb-1">
          <button
            type="button"
            onClick={() => patchFb({ resolved: !fb.resolved })}
            className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors"
            style={{
              borderColor: fb.resolved ? "var(--evergreen)" : "var(--border-subtle)",
              backgroundColor: fb.resolved
                ? "color-mix(in srgb, var(--evergreen) 14%, var(--bg-surface))"
                : "var(--bg-canvas)",
              color: fb.resolved ? "var(--evergreen)" : "var(--text-primary)",
            }}
          >
            <Check className="w-3.5 h-3.5" />
            <span>{fb.resolved ? "Integrated" : "Mark Integrated"}</span>
          </button>

          <span
            className="text-[11px] inline-flex items-center gap-1 tabular-nums"
            style={{ color: "var(--text-muted)" }}
          >
            <RotateCcw className="w-3 h-3" />
            <span>{fb.routes.length} return paths</span>
          </span>
        </div>

        <AutoWrapTitleField
          entityKey={`compass-feedback-${fb.id}`}
          value={fb.title}
          onChange={(nextVal) => patchFb({ title: nextVal })}
          placeholder="Headline lesson or signal…"
          ariaLabel="Feedback headline"
          className="text-xl font-semibold leading-snug tracking-tight placeholder:opacity-50"
          style={{ color: "var(--text-primary)" }}
        />
      </EditorialHeader>

      <TabStrip
        activeTab={activeTab}
        onChange={setActiveTab}
        linksCount={fbLinksCount}
        accentColor="var(--evergreen)"
      />

      <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
        {activeTab === "content" ? (
          <>
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Reflection
              </span>
              <textarea
                rows={6}
                value={fb.reflection}
                onChange={(e) => patchFb({ reflection: e.target.value })}
                placeholder="Capture what happened, what surprised you, and what to refine next…"
                className="w-full px-3.5 py-3 rounded-xl border text-xs bg-transparent focus:outline-none focus:border-[var(--evergreen)] resize-y leading-relaxed"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              />
            </div>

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
                        borderColor: active ? "var(--evergreen)" : "var(--border-subtle)",
                        backgroundColor: active
                          ? "color-mix(in srgb, var(--evergreen) 11%, var(--bg-surface))"
                          : "var(--bg-canvas)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => toggleRoute(route)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer text-xs font-medium"
                        style={{ color: active ? "var(--evergreen)" : "var(--text-secondary)" }}
                      >
                        <span
                          className="w-4 h-4 rounded-[4px] border shrink-0 flex items-center justify-center"
                          style={{
                            borderColor: active ? "var(--evergreen)" : "var(--border-strong)",
                            backgroundColor: active ? "var(--evergreen)" : "transparent",
                            color: "var(--bg-canvas)",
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
                            borderColor: "var(--evergreen)",
                            backgroundColor: "var(--bg-surface)",
                            color: "var(--evergreen)",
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
          </>
        ) : (
          <div className="space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Target Skill Family
              </span>
              <select
                value={fb.targetFamily ?? ""}
                onChange={(e) => patchFb({ targetFamily: e.target.value || null })}
                className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--evergreen)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">None</option>
                {families.map((fam) => (
                  <option key={fam} value={fam}>
                    {fam}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Target Strategy List
              </span>
              <select
                value={fb.targetListId ?? ""}
                onChange={(e) => patchFb({ targetListId: e.target.value || null })}
                className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--evergreen)]"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-primary)",
                }}
              >
                <option value="">None</option>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title || "Untitled List"}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Linked Reflection Note
              </span>
              <div className="flex items-center gap-2">
                <select
                  value={fb.linkedNoteId ?? ""}
                  onChange={(e) => patchFb({ linkedNoteId: e.target.value || null })}
                  className="flex-1 h-9 px-2.5 rounded-lg border text-xs focus:outline-none focus:border-[var(--evergreen)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-canvas)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="">No linked note</option>
                  {notes
                    .filter((n) => !n.archived)
                    .map((n) => (
                      <option key={n.id} value={n.id}>
                        {n.title || "Untitled Note"}
                      </option>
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
                      color: "var(--evergreen)",
                    }}
                    title="Open linked note"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </label>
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
        <span className="text-[10.5px] truncate" style={{ color: "var(--text-muted)" }}>
          {fbUpdatedLabel ? `Logged ${fbUpdatedLabel}` : ""}
        </span>
        <button
          type="button"
          onClick={deleteFb}
          className="h-7 px-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] hover:text-[var(--danger)]"
          style={{ color: "var(--text-muted)" }}
          title="Delete feedback entry"
          aria-label="Delete feedback entry"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete</span>
        </button>
      </div>
    </div>
  );
};
