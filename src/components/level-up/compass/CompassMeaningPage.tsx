import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Compass,
  FileText,
  Plus,
  Search,
  X,
} from "lucide-react";
import type { CompassMeaningAnchor, Entry } from "../../../types";
import { TiptapEditor } from "../../TiptapEditor";
import { AutoWrapTitleField } from "../../ui/AutoWrapTitleField";
import { stripHtmlToPlainText } from "../../../lib/compassUtils";

interface CompassMeaningPageProps {
  meaning: CompassMeaningAnchor;
  notes: Entry[];
  onBack: () => void;
  onUpdate: (patch: Partial<CompassMeaningAnchor>) => void;
  onJumpToNote: (noteId: string) => void;
  embedded?: boolean;
}

export const CompassMeaningPage: React.FC<CompassMeaningPageProps> = ({
  meaning,
  notes,
  onBack,
  onUpdate,
  onJumpToNote,
  embedded = false,
}) => {
  const [notePickerOpen, setNotePickerOpen] = useState(false);
  const [noteQuery, setNoteQuery] = useState("");

  const noteById = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);

  const candidates = useMemo(() => {
    const q = noteQuery.trim().toLowerCase();
    return notes
      .filter((n) => !n.archived)
      .filter((n) =>
        !q ? true : (n.title || "Untitled Note").toLowerCase().includes(q),
      );
  }, [notes, noteQuery]);

  const toggleNote = (noteId: string) => {
    const exists = meaning.linkedNoteIds.includes(noteId);
    const next = exists
      ? meaning.linkedNoteIds.filter((id) => id !== noteId)
      : [...meaning.linkedNoteIds, noteId];
    onUpdate({ linkedNoteIds: next, updatedAt: new Date().toISOString() });
  };

  // Seed Tiptap with legacy summary if bodyHtml hasn't been written yet
  const initialBody =
    meaning.bodyHtml !== undefined && meaning.bodyHtml.length > 0
      ? meaning.bodyHtml
      : meaning.summary.trim()
        ? `<p>${meaning.summary
            .trim()
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")}</p>`
        : "";

  const updatedLabel = useMemo(() => {
    if (!meaning.updatedAt) return null;
    try {
      return new Date(meaning.updatedAt).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return null;
    }
  }, [meaning.updatedAt]);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div
        className={
          embedded
            ? "px-4 py-4 pb-12 space-y-4"
            : "max-w-4xl mx-auto px-4 sm:px-8 py-6 pb-20 space-y-6"
        }
      >
        {/* Top Breadcrumb Bar */}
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

          <div
            className="flex items-center gap-2 text-[11px]"
            style={{ color: "var(--text-muted)" }}
          >
            <span
              className="inline-flex items-center gap-1 font-medium"
              style={{ color: "var(--accent)" }}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>Meaning of Life → Happiness</span>
            </span>
            {updatedLabel && (
              <>
                <span aria-hidden="true">·</span>
                <span>Updated {updatedLabel}</span>
              </>
            )}
          </div>
        </div>

        {/* Editable Page Surface */}
        <article
          className={
            embedded
              ? "rounded-xl border px-4 py-5 space-y-4"
              : "rounded-xl border px-5 sm:px-10 py-8 space-y-6"
          }
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Headline */}
          <div
            className="pb-4 border-b space-y-1.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <AutoWrapTitleField
              entityKey="compass-meaning-page-title"
              value={meaning.statement}
              onChange={(nextVal) =>
                onUpdate({
                  statement: nextVal,
                  updatedAt: new Date().toISOString(),
                })
              }
              placeholder="Write your core Meaning of Life → Happiness anchor…"
              ariaLabel="Meaning of Life headline"
              className="text-2xl sm:text-3xl font-semibold leading-snug tracking-tight placeholder:opacity-50"
              style={{ color: "var(--text-primary)" }}
            />
            <p className="text-xs" style={{ color: "var(--text-muted)" }}>
              Supports Markdown shortcuts (# headings, - bullets, [] tasks, &gt; quotes, **bold**).
            </p>
          </div>

          {/* Kanso Rich Tiptap Editor */}
          <div className="min-h-[340px]">
            <TiptapEditor
              docId="compass-meaning-anchor"
              content={initialBody}
              variant="borderless"
              minHeight={340}
              allNotes={notes}
              onOpenNote={(noteId) => onJumpToNote(noteId)}
              placeholder="Explore what makes life meaningful and genuinely happy for you. Type '/' or use Markdown shortcuts…"
              onChange={(html) => {
                const plain = stripHtmlToPlainText(html);
                onUpdate({
                  bodyHtml: html,
                  summary: plain.slice(0, 240),
                  updatedAt: new Date().toISOString(),
                });
              }}
            />
          </div>
        </article>

        {/* Optional Linked Notes Strip */}
        <section
          className="rounded-xl border p-5 space-y-3"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-semibold" style={{ color: "var(--text-primary)" }}>
                Linked Notes
              </h3>
              <p className="text-[11px]" style={{ color: "var(--text-muted)" }}>
                Attach deeper essays or journal entries from Notes View.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setNotePickerOpen((v) => !v)}
              className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                backgroundColor: "var(--bg-canvas)",
                color: notePickerOpen ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {notePickerOpen ? (
                <>
                  <span>Done</span>
                </>
              ) : (
                <>
                  <Plus className="w-3.5 h-3.5" />
                  <span>Link note</span>
                </>
              )}
            </button>
          </div>

          {meaning.linkedNoteIds.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {meaning.linkedNoteIds.map((nid) => {
                const note = noteById.get(nid);
                return (
                  <div
                    key={nid}
                    className="inline-flex items-center gap-1.5 h-8 pl-2.5 pr-1.5 rounded-lg border text-xs"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-canvas)",
                      color: "var(--text-primary)",
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => note && onJumpToNote(nid)}
                      className="inline-flex items-center gap-1.5 cursor-pointer hover:underline max-w-[220px]"
                      disabled={!note}
                    >
                      <FileText
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                      <span className="truncate">
                        {note ? note.title || "Untitled Note" : "Missing note"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleNote(nid)}
                      className="w-5 h-5 rounded flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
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

          {notePickerOpen && (
            <div className="space-y-2 pt-2 border-t" style={{ borderColor: "var(--border-subtle)" }}>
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
              <div className="max-h-48 overflow-y-auto space-y-1">
                {candidates.length === 0 ? (
                  <p className="text-xs px-2 py-2" style={{ color: "var(--text-muted)" }}>
                    No matching notes found.
                  </p>
                ) : (
                  candidates.slice(0, 24).map((note) => {
                    const active = meaning.linkedNoteIds.includes(note.id);
                    return (
                      <button
                        key={note.id}
                        type="button"
                        onClick={() => toggleNote(note.id)}
                        className="w-full text-left px-3 py-2 rounded-lg text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          backgroundColor: active ? "var(--accent-soft)" : "transparent",
                          color: active ? "var(--accent)" : "var(--text-primary)",
                        }}
                      >
                        <span className="truncate">{note.title || "Untitled Note"}</span>
                        <span className="text-[11px] shrink-0 opacity-80">
                          {active ? "Linked" : "Link"}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
