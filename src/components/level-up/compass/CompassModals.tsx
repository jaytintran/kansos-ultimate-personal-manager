import React, { useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus, Trash2, X } from "lucide-react";
import type {
  CompassCodeCard,
  CompassCodeCategory,
  CompassFeedbackEntry,
  CompassFeedbackRoute,
  Entry,
  ListCollection,
} from "../../../types";
import { FEEDBACK_ROUTE_META, stripHtmlToPlainText } from "../../../lib/compassUtils";
import { levelUpUid } from "../../../lib/levelUpUtils";
import { TiptapEditor } from "../../TiptapEditor";

const ALL_FEEDBACK_ROUTES: CompassFeedbackRoute[] = [
  "exp-system",
  "revise-plan",
  "revise-action",
];

// ============================================================================
// Create Core of Code Card Modal (Continuous Capture)
// ============================================================================

export const CreateCodeCardModal: React.FC<{
  categories: CompassCodeCategory[];
  defaultCategoryId?: string;
  families: string[];
  notes: Entry[];
  onClose: () => void;
  onCreate: (card: Omit<CompassCodeCard, "id" | "sortOrder" | "createdAt" | "updatedAt">) => void;
}> = ({ categories, defaultCategoryId, families, notes, onClose, onCreate }) => {
  const resolvedCategoryId =
    defaultCategoryId && categories.some((c) => c.id === defaultCategoryId)
      ? defaultCategoryId
      : categories[0]?.id ?? "cat-values";

  const titleRef = useRef<HTMLInputElement>(null);
  const [categoryId, setCategoryId] = useState(resolvedCategoryId);
  const [title, setTitle] = useState("");
  const [bodyHtml, setBodyHtml] = useState("");
  const [editorKey, setEditorKey] = useState(0);
  const [linkedFamilyNames, setLinkedFamilyNames] = useState<string[]>([]);
  const [linkedNoteIds, setLinkedNoteIds] = useState<string[]>([]);
  const [noteQuery, setNoteQuery] = useState("");
  const [addedCount, setAddedCount] = useState(0);

  const activeCategory = categories.find((c) => c.id === categoryId);
  const availableNotes = notes
    .filter((n) => !n.archived)
    .filter((n) => {
      const q = noteQuery.trim().toLowerCase();
      if (!q) return true;
      return (n.title || "Untitled Note").toLowerCase().includes(q);
    });

  const toggleFamily = (fam: string) => {
    setLinkedFamilyNames((prev) =>
      prev.includes(fam) ? prev.filter((f) => f !== fam) : [...prev, fam],
    );
  };

  const toggleNote = (id: string) => {
    setLinkedNoteIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          const plain = stripHtmlToPlainText(bodyHtml);
          onCreate({
            categoryId,
            title: title.trim(),
            summary: plain.slice(0, 280),
            bodyHtml: plain ? bodyHtml : "",
            linkedFamilyNames,
            linkedNoteIds,
          });
          setAddedCount((c) => c + 1);
          setTitle("");
          setBodyHtml("");
          setEditorKey((k) => k + 1);
          setLinkedFamilyNames([]);
          setLinkedNoteIds([]);
          setNoteQuery("");
          requestAnimationFrame(() => titleRef.current?.focus());
        }}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              Add Core of Code Card
            </h2>
            {activeCategory?.prompt && (
              <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                {activeCategory.prompt}
              </p>
            )}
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

        {/* Category segmented selector */}
        <div className="flex flex-wrap gap-1 p-1 rounded-lg border" style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}>
          {categories.map((cat) => {
            const active = categoryId === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryId(cat.id)}
                className="h-7 px-2.5 rounded-md text-xs font-medium cursor-pointer transition-colors whitespace-nowrap"
                style={{
                  backgroundColor: active ? "var(--bg-elevated)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-muted)",
                  boxShadow: active ? "var(--shadow-card)" : "none",
                }}
              >
                {cat.name}
              </button>
            );
          })}
        </div>

        <input
          ref={titleRef}
          type="text"
          autoFocus
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Statement or headline (e.g. Craft over speed)"
          className="w-full h-9 px-3 rounded-lg border text-sm bg-transparent focus:outline-none focus:border-[var(--accent)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        />

        <div
          className="rounded-xl border px-3.5 py-3 transition-colors focus-within:border-[var(--accent)]"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-canvas)",
          }}
        >
          <TiptapEditor
            key={`create-core-card-${editorKey}`}
            docId={`compass-create-card-${editorKey}`}
            content={bodyHtml}
            variant="borderless"
            minHeight={180}
            allNotes={notes}
            placeholder="Write how this shapes your decisions and conduct — supports Markdown shortcuts, lists, quotes, bold, and [[links]]…"
            onChange={(html) => setBodyHtml(html)}
          />
        </div>

        {families.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
              Connected Skill Families (optional)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {families.map((fam) => {
                const selected = linkedFamilyNames.includes(fam);
                return (
                  <button
                    key={fam}
                    type="button"
                    onClick={() => toggleFamily(fam)}
                    className="h-7 px-2.5 rounded-md border text-xs cursor-pointer transition-colors"
                    style={{
                      borderColor: selected ? "var(--accent)" : "var(--border-subtle)",
                      backgroundColor: selected ? "var(--accent-soft)" : "var(--bg-canvas)",
                      color: selected ? "var(--accent)" : "var(--text-secondary)",
                    }}
                  >
                    {fam}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {notes.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
                Link Notes (optional)
              </span>
              {linkedNoteIds.length > 0 && (
                <span className="text-[11px] tabular-nums" style={{ color: "var(--accent)" }}>
                  {linkedNoteIds.length} linked
                </span>
              )}
            </div>
            <input
              type="text"
              value={noteQuery}
              onChange={(e) => setNoteQuery(e.target.value)}
              placeholder="Filter notes..."
              className="w-full h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
            <div
              className="max-h-28 overflow-y-auto rounded-lg border p-1 space-y-0.5"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-canvas)" }}
            >
              {availableNotes.slice(0, 30).map((n) => {
                const checked = linkedNoteIds.includes(n.id);
                return (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => toggleNote(n.id)}
                    className="w-full text-left px-2 py-1.5 rounded text-xs flex items-center justify-between gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <span className="truncate" style={{ color: "var(--text-primary)" }}>
                      {n.title || "Untitled Note"}
                    </span>
                    {checked && <Check className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--accent)" }} />}
                  </button>
                );
              })}
              {availableNotes.length === 0 && (
                <div className="px-2 py-2 text-[11px]" style={{ color: "var(--text-muted)" }}>
                  No matching notes.
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
            {addedCount > 0 ? `${addedCount} ${addedCount === 1 ? "card" : "cards"} added` : ""}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              {addedCount > 0 ? "Done" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              Add Card
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// Log Feedback Modal (Continuous Capture)
// ============================================================================

export const LogFeedbackModal: React.FC<{
  families: string[];
  lists: ListCollection[];
  notes: Entry[];
  onClose: () => void;
  onCreate: (entry: Omit<CompassFeedbackEntry, "id" | "createdAt" | "resolved">) => void;
}> = ({ families, lists, notes, onClose, onCreate }) => {
  const titleRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [reflection, setReflection] = useState("");
  const [routes, setRoutes] = useState<CompassFeedbackRoute[]>(["exp-system"]);
  const [targetFamily, setTargetFamily] = useState("");
  const [targetListId, setTargetListId] = useState("");
  const [linkedNoteId, setLinkedNoteId] = useState("");
  const [addedCount, setAddedCount] = useState(0);

  const toggleRoute = (route: CompassFeedbackRoute) => {
    setRoutes((prev) =>
      prev.includes(route) ? prev.filter((r) => r !== route) : [...prev, route],
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim() && !reflection.trim()) return;
          onCreate({
            title: title.trim() || reflection.trim().slice(0, 60),
            reflection: reflection.trim(),
            routes,
            targetFamily: targetFamily || null,
            targetListId: targetListId || null,
            linkedNoteId: linkedNoteId || null,
          });
          setAddedCount((c) => c + 1);
          setTitle("");
          setReflection("");
          setLinkedNoteId("");
          requestAnimationFrame(() => titleRef.current?.focus());
        }}
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              Log Feedback
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Capture what reality taught you and route it back up the loop.
            </p>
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

        <input
          ref={titleRef}
          type="text"
          autoFocus
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Headline (e.g. Morning deep-work streak doubled output)"
          className="w-full h-9 px-3 rounded-lg border text-sm bg-transparent focus:outline-none focus:border-[var(--accent)]"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        />

        <textarea
          rows={3}
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
          placeholder="What happened, what outcome followed, and what should shift?"
          className="w-full px-3 py-2 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)] resize-y leading-relaxed"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
        />

        <div className="space-y-1.5">
          <div className="text-[11px] font-medium" style={{ color: "var(--text-secondary)" }}>
            Route back into the loop
          </div>
          <div className="space-y-1.5">
            {ALL_FEEDBACK_ROUTES.map((route) => {
              const active = routes.includes(route);
              const meta = FEEDBACK_ROUTE_META[route];
              return (
                <button
                  key={route}
                  type="button"
                  onClick={() => toggleRoute(route)}
                  className="w-full text-left px-3 py-2 rounded-lg border flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  style={{
                    borderColor: active ? "var(--accent)" : "var(--border-subtle)",
                    backgroundColor: active ? "var(--accent-soft)" : "var(--bg-canvas)",
                  }}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium" style={{ color: active ? "var(--accent)" : "var(--text-primary)" }}>
                      {meta.label}
                    </div>
                    <div className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                      {meta.description}
                    </div>
                  </div>
                  {active && <Check className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Target Family (optional)</span>
            <select
              value={targetFamily}
              onChange={(e) => setTargetFamily(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            >
              <option value="">None</option>
              {families.map((fam) => (
                <option key={fam} value={fam}>{fam}</option>
              ))}
            </select>
          </label>

          <label className="space-y-1">
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Target List (optional)</span>
            <select
              value={targetListId}
              onChange={(e) => setTargetListId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            >
              <option value="">None</option>
              {lists.map((l) => (
                <option key={l.id} value={l.id}>{l.title || "Untitled List"}</option>
              ))}
            </select>
          </label>
        </div>

        {notes.length > 0 && (
          <label className="block space-y-1">
            <span className="text-[11px]" style={{ color: "var(--text-muted)" }}>Link Reflection Note (optional)</span>
            <select
              value={linkedNoteId}
              onChange={(e) => setLinkedNoteId(e.target.value)}
              className="w-full h-9 px-2.5 rounded-lg border text-xs focus:outline-none"
              style={{ borderColor: "var(--border-subtle)", backgroundColor: "var(--bg-surface)", color: "var(--text-primary)" }}
            >
              <option value="">No linked note</option>
              {notes.filter((n) => !n.archived).map((n) => (
                <option key={n.id} value={n.id}>{n.title || "Untitled Note"}</option>
              ))}
            </select>
          </label>
        )}

        <div className="flex items-center justify-between gap-2 pt-1">
          <span className="text-[11px] tabular-nums" style={{ color: "var(--text-muted)" }}>
            {addedCount > 0 ? `${addedCount} logged` : ""}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
            >
              {addedCount > 0 ? "Done" : "Cancel"}
            </button>
            <button
              type="submit"
              disabled={!title.trim() && !reflection.trim()}
              className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
            >
              Save Feedback
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

// ============================================================================
// Manage Core of Code Categories Modal
// ============================================================================

export const ManageCategoriesModal: React.FC<{
  categories: CompassCodeCategory[];
  cardCountByCategory: Map<string, number>;
  onClose: () => void;
  onSave: (nextCategories: CompassCodeCategory[]) => void;
}> = ({ categories, cardCountByCategory, onClose, onSave }) => {
  const [draft, setDraft] = useState<CompassCodeCategory[]>(
    categories.map((c) => ({ ...c })),
  );
  const [newName, setNewName] = useState("");
  const [newPrompt, setNewPrompt] = useState("");

  const addCategory = () => {
    const clean = newName.trim();
    if (!clean) return;
    setDraft((prev) => [
      ...prev,
      {
        id: levelUpUid("ccat"),
        name: clean,
        prompt: newPrompt.trim(),
        sortOrder: prev.length,
      },
    ]);
    setNewName("");
    setNewPrompt("");
  };

  const move = (idx: number, delta: number) => {
    const target = idx + delta;
    if (target < 0 || target >= draft.length) return;
    setDraft((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next.map((c, i) => ({ ...c, sortOrder: i }));
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[85vh] overflow-y-auto rounded-xl border p-5 space-y-4"
        style={{
          backgroundColor: "var(--bg-elevated)",
          borderColor: "var(--border-strong)",
          boxShadow: "var(--shadow-popover)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
              Core of Code Categories
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
              Organize values, beliefs, paradigms, principles, or add your own.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
            style={{ color: "var(--text-muted)" }}
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          {draft.map((cat, idx) => {
            const count = cardCountByCategory.get(cat.id) ?? 0;
            return (
              <div
                key={cat.id}
                className="rounded-lg border p-3 space-y-2"
                style={{
                  borderColor: "var(--border-subtle)",
                  backgroundColor: "var(--bg-canvas)",
                }}
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={cat.name}
                    onChange={(e) =>
                      setDraft((prev) =>
                        prev.map((c) =>
                          c.id === cat.id ? { ...c, name: e.target.value } : c,
                        ),
                      )
                    }
                    className="flex-1 h-8 px-2.5 rounded-md border text-xs font-medium bg-transparent focus:outline-none focus:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                  <span className="text-[11px] tabular-nums shrink-0" style={{ color: "var(--text-muted)" }}>
                    {count}
                  </span>
                  <button
                    type="button"
                    onClick={() => move(idx, -1)}
                    disabled={idx === 0}
                    className="p-1 rounded hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                    style={{ color: "var(--text-secondary)" }}
                    aria-label="Move up"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => move(idx, 1)}
                    disabled={idx === draft.length - 1}
                    className="p-1 rounded hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                    style={{ color: "var(--text-secondary)" }}
                    aria-label="Move down"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDraft((prev) => prev.filter((c) => c.id !== cat.id))}
                    disabled={draft.length <= 1}
                    className="p-1 rounded hover:text-[var(--danger)] disabled:opacity-30 cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                    title={draft.length <= 1 ? "At least one category required" : "Delete category (cards move to first remaining category)"}
                    aria-label="Delete category"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <input
                  type="text"
                  value={cat.prompt}
                  onChange={(e) =>
                    setDraft((prev) =>
                      prev.map((c) =>
                        c.id === cat.id ? { ...c, prompt: e.target.value } : c,
                      ),
                    )
                  }
                  placeholder="Guiding prompt for this category..."
                  className="w-full h-7.5 px-2.5 rounded-md border text-[11px] bg-transparent focus:outline-none focus:border-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-secondary)",
                  }}
                />
              </div>
            );
          })}
        </div>

        <div className="pt-2 border-t space-y-2" style={{ borderColor: "var(--border-subtle)" }}>
          <div className="text-xs font-medium" style={{ color: "var(--text-primary)" }}>
            Add Category
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Anti-Values, Rituals"
              className="flex-1 h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
              style={{ borderColor: "var(--border-subtle)", color: "var(--text-primary)" }}
            />
            <button
              type="button"
              onClick={addCategory}
              disabled={!newName.trim()}
              className="h-8 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1 cursor-pointer disabled:opacity-45"
              style={{ borderColor: "var(--border-strong)", color: "var(--text-primary)" }}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>
          <input
            type="text"
            value={newPrompt}
            onChange={(e) => setNewPrompt(e.target.value)}
            placeholder="Optional guiding prompt..."
            className="w-full h-8 px-2.5 rounded-lg border text-xs bg-transparent focus:outline-none focus:border-[var(--accent)]"
            style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-1">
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
            onClick={() => {
              const normalized = draft.map((c, idx) => ({
                ...c,
                name: c.name.trim() || `Category ${idx + 1}`,
                sortOrder: idx,
              }));
              onSave(normalized);
              onClose();
            }}
            className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
            style={{ backgroundColor: "var(--accent)", color: "var(--accent-fg)" }}
          >
            Save Categories
          </button>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// In-App Confirm Modal (Replaces window.confirm)
// ============================================================================

export const ConfirmCompassActionModal: React.FC<{
  title: string;
  description: string;
  confirmLabel: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ title, description, confirmLabel, danger, onCancel, onConfirm }) => (
  <div
    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45"
    onClick={onCancel}
  >
    <div
      className="w-full max-w-sm rounded-xl border p-5 space-y-4"
      style={{
        backgroundColor: "var(--bg-elevated)",
        borderColor: "var(--border-strong)",
        boxShadow: "var(--shadow-popover)",
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div className="space-y-1.5">
        <h3 className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
          {title}
        </h3>
        <p className="text-xs leading-relaxed" style={{ color: "var(--text-secondary)" }}>
          {description}
        </p>
      </div>
      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer"
          style={{ borderColor: "var(--border-subtle)", color: "var(--text-secondary)" }}
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="h-8 px-3.5 rounded-lg text-xs font-medium cursor-pointer"
          style={{
            backgroundColor: danger ? "var(--danger)" : "var(--accent)",
            color: "#ffffff",
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </div>
  </div>
);
