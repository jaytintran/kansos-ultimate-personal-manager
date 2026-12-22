import React, { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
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

function getNotePreview(note: Entry | undefined): string {
  if (!note) return "Note unavailable or deleted";
  const raw = note.contentPreview?.trim() || stripHtmlToPlainText(note.content || "");
  const clean = raw.replace(/\s+/g, " ").trim();
  if (!clean) return "No content yet";
  return clean.length > 96 ? `${clean.slice(0, 95).trimEnd()}…` : clean;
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

  const renderLinkedNotesSection = (isEmbedded: boolean) => (
    <section
      className={
        isEmbedded
          ? "pt-5 mt-5 border-t space-y-3"
          : "rounded-xl border p-5 space-y-3"
      }
      style={{
        borderColor: "var(--border-subtle)",
        backgroundColor: isEmbedded ? "transparent" : "var(--bg-surface)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3
              className="text-xs font-semibold tracking-wide uppercase"
              style={{ color: "var(--text-secondary)" }}
            >
              Linked Notes
            </h3>
            {meaning.linkedNoteIds.length > 0 && (
              <span
                className="text-[10.5px] font-medium tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {meaning.linkedNoteIds.length}
              </span>
            )}
          </div>
          {!isEmbedded && (
            <p className="text-[11px] mt-0.5" style={{ color: "var(--text-muted)" }}>
              Attach deeper essays or journal entries from Notes View.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setNotePickerOpen((v) => !v)}
          className="h-7 px-2.5 rounded-md border text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] shrink-0"
          style={{
            borderColor: notePickerOpen ? "var(--accent)" : "var(--border-subtle)",
            backgroundColor: notePickerOpen ? "var(--accent-soft)" : "var(--bg-canvas)",
            color: notePickerOpen ? "var(--accent)" : "var(--text-secondary)",
          }}
        >
          {notePickerOpen ? (
            <span>Done</span>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>Link note</span>
            </>
          )}
        </button>
      </div>

      {meaning.linkedNoteIds.length === 0 && !notePickerOpen ? (
        <p className="text-xs py-1" style={{ color: "var(--text-muted)" }}>
          No notes linked yet. Connect essays or reflections to ground this anchor.
        </p>
      ) : (
        meaning.linkedNoteIds.length > 0 && (
          <div className="space-y-1.5">
            {meaning.linkedNoteIds.map((nid) => {
              const note = noteById.get(nid);
              const preview = getNotePreview(note);
              return (
                <div
                  key={nid}
                  className="group flex items-start gap-2.5 px-2.5 py-2 rounded-lg border transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: isEmbedded ? "var(--bg-canvas)" : "var(--bg-canvas)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => note && onJumpToNote(nid)}
                    disabled={!note}
                    className="flex-1 min-w-0 flex items-start gap-2.5 text-left cursor-pointer disabled:cursor-default"
                  >
                    <span
                      className="w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5"
                      style={{
                        backgroundColor: "var(--accent-soft)",
                        color: "var(--accent)",
                      }}
                    >
                      <FileText className="w-3.5 h-3.5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-xs font-medium truncate leading-snug"
                        style={{
                          color: note ? "var(--text-primary)" : "var(--text-muted)",
                        }}
                      >
                        {note ? note.title || "Untitled Note" : "Missing note"}
                      </div>
                      <div
                        className="text-[11px] truncate mt-0.5 leading-snug"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {preview}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleNote(nid)}
                    className="w-6 h-6 rounded-md flex items-center justify-center shrink-0 cursor-pointer transition-opacity sm:opacity-60 sm:group-hover:opacity-100 hover:bg-[var(--bg-surface)] hover:text-[var(--danger)]"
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
        )
      )}

      {notePickerOpen && (
        <div
          className="space-y-2 pt-2.5 border-t"
          style={{ borderColor: "var(--border-subtle)" }}
        >
          <div
            className="flex items-center gap-2 px-2.5 h-8 rounded-lg border"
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
          <div className="max-h-52 overflow-y-auto space-y-1">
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
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center gap-2.5 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      backgroundColor: active ? "var(--accent-soft)" : "transparent",
                    }}
                  >
                    <FileText
                      className="w-3.5 h-3.5 shrink-0"
                      style={{
                        color: active ? "var(--accent)" : "var(--text-muted)",
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <div
                        className="font-medium truncate"
                        style={{
                          color: active ? "var(--accent)" : "var(--text-primary)",
                        }}
                      >
                        {note.title || "Untitled Note"}
                      </div>
                      <div
                        className="text-[10.5px] truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {getNotePreview(note)}
                      </div>
                    </div>
                    {active && (
                      <Check
                        className="w-3.5 h-3.5 shrink-0"
                        style={{ color: "var(--accent)" }}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </section>
  );

  if (embedded) {
    return (
      <div
        className="flex-1 min-h-0 flex flex-col overflow-hidden"
        style={{ backgroundColor: "var(--bg-surface)" }}
      >
        {/* Subtle Top Accent Header */}
        <div
          className="px-4 pt-3 pb-4 border-b shrink-0 space-y-2.5"
          style={{
            borderColor: "var(--border-subtle)",
            background:
              "linear-gradient(180deg, var(--accent-soft) 0%, transparent 100%)",
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={onBack}
              className="h-7 px-2 -ml-2 rounded-md inline-flex items-center gap-1 text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>

            <div
              className="flex items-center gap-1.5 text-[11px] min-w-0"
              style={{ color: "var(--text-muted)" }}
            >
              <Compass
                className="w-3.5 h-3.5 shrink-0"
                style={{ color: "var(--accent)" }}
              />
              <span
                className="font-medium truncate"
                style={{ color: "var(--accent)" }}
              >
                Meaning → Happiness
              </span>
              {updatedLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="shrink-0">{updatedLabel}</span>
                </>
              )}
            </div>
          </div>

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
            className="text-xl font-semibold leading-snug tracking-tight placeholder:opacity-50"
            style={{ color: "var(--text-primary)" }}
          />
        </div>

        {/* Clean Open Canvas Body + Linked Notes */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 pb-12">
          <div className="min-h-[260px]">
            <TiptapEditor
              docId="compass-meaning-anchor"
              content={initialBody}
              variant="borderless"
              minHeight={260}
              allNotes={notes}
              onOpenNote={(noteId) => onJumpToNote(noteId)}
              placeholder="Explore what makes life meaningful and genuinely happy for you…"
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

          {renderLinkedNotesSection(true)}
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto">
      <div className="max-w-4xl mx-auto px-4 sm:px-8 py-6 pb-20 space-y-6">
        {/* Top Breadcrumb Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="h-8 px-2.5 -ml-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
            style={{ color: "var(--text-secondary)" }}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Compass</span>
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
          className="rounded-xl border px-5 sm:px-10 py-8 space-y-6"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Headline */}
          <div
            className="pb-4 border-b"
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
              placeholder="Explore what makes life meaningful and genuinely happy for you…"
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

        {/* Linked Notes Section */}
        {renderLinkedNotesSection(false)}
      </div>
    </div>
  );
};
