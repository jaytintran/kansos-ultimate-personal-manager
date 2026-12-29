import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ExternalLink,
  PanelTop,
  Pin,
  Plus,
  Star,
  X,
} from "lucide-react";
import {
  computeContactBioDerivedFields,
  computeEntryDerivedFields,
  computeListItemDerivedFields,
  resolveContactBio,
  resolveEntryContent,
  resolveListItemContent,
  saveContactBody,
  saveListItemBody,
  saveNoteBody,
  shouldExternalizeContactBio,
  shouldExternalizeEntryBody,
  shouldExternalizeListItemBody,
} from "../../lib/bodyStore";
import { useResolvedBookCover } from "../../lib/coverStore";
import {
  computeSameVibeItems,
  extractDomainLabel,
  formatRelativeDate,
  type ResolvedSearchCard,
} from "../../lib/searchSpaces";
import { stripHtmlToText } from "../../utils/date";
import type {
  KansoWorkspace,
  ListItemStatus,
  NoteStatus,
} from "../../types";

interface SearchPeekEditorProps {
  card: ResolvedSearchCard;
  allCardsPool: ResolvedSearchCard[];
  workspace: KansoWorkspace;
  variant: "drawer" | "tab";
  canGoBack?: boolean;
  onGoBack?: () => void;
  onClose?: () => void;
  onOpenInTab?: (card: ResolvedSearchCard) => void;
  onJumpToView: (card: ResolvedSearchCard) => void;
  onSelectRelated: (card: ResolvedSearchCard) => void;
  onUpdateEntry: (id: string, patch: Partial<KansoWorkspace["entries"][number]>) => void;
  onToggleEntryCompleted: (id: string) => void;
  onUpdateListItem: (id: string, patch: Partial<KansoWorkspace["listItems"][number]>) => void;
  onUpdateHabit: (id: string, patch: Partial<KansoWorkspace["habits"][number]>) => void;
  onUpdateContact: (id: string, patch: Partial<NonNullable<KansoWorkspace["contacts"]>[number]>) => void;
}

const NOTE_STATUS_OPTIONS: Array<{ value: NoteStatus; label: string }> = [
  { value: "inbox", label: "Inbox" },
  { value: "draft", label: "Draft" },
  { value: "active", label: "Active" },
  { value: "evergreen", label: "Evergreen" },
  { value: "archived", label: "Archived" },
];

const LIST_STATUS_OPTIONS: Array<{ value: ListItemStatus; label: string }> = [
  { value: "inbox", label: "Inbox" },
  { value: "processing", label: "Processing" },
  { value: "done", label: "Done" },
  { value: "evergreen", label: "Evergreen" },
  { value: "maybe-later", label: "Maybe later" },
  { value: "dropped", label: "Dropped" },
];

function plainTextToHtmlParagraphs(text: string): string {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
  return escaped
    .split(/\n{2,}/)
    .map((block) => `<p>${block.replace(/\n/g, "<br>")}</p>`)
    .join("");
}

export const SearchPeekEditor: React.FC<SearchPeekEditorProps> = ({
  card,
  allCardsPool,
  workspace,
  variant,
  canGoBack = false,
  onGoBack,
  onClose,
  onOpenInTab,
  onJumpToView,
  onSelectRelated,
  onUpdateEntry,
  onToggleEntryCompleted,
  onUpdateListItem,
  onUpdateHabit,
  onUpdateContact,
}) => {
  const [titleDraft, setTitleDraft] = useState(card.title);
  const [bodyDraft, setBodyDraft] = useState("");
  const [bodyLoading, setBodyLoading] = useState(false);
  const [bodyDirty, setBodyDirty] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [tagInput, setTagInput] = useState("");
  const [urlDraft, setUrlDraft] = useState(card.url || "");
  const [providerDraft, setProviderDraft] = useState(
    card.listItem?.provider || "",
  );
  const [resourceTypeDraft, setResourceTypeDraft] = useState(
    card.listItem?.resourceType || "",
  );

  const resolvedBookCover = useResolvedBookCover(card.book?.coverDataUrl);
  const saveTimerRef = useRef<number | null>(null);
  const latestEntityKeyRef = useRef(`${card.entityKind}:${card.entityId}`);
  latestEntityKeyRef.current = `${card.entityKind}:${card.entityId}`;

  // Sync scalar drafts whenever the inspected entity changes
  useEffect(() => {
    setTitleDraft(card.title);
    setUrlDraft(card.listItem?.url || "");
    setProviderDraft(card.listItem?.provider || "");
    setResourceTypeDraft(card.listItem?.resourceType || "");
    setTagInput("");
    setBodyDirty(false);
    setSaveState("idle");

    let cancelled = false;
    const loadBody = async () => {
      if (card.entityKind === "note" && card.note) {
        setBodyLoading(true);
        try {
          const html = await resolveEntryContent(card.note);
          if (!cancelled) {
            setBodyDraft(stripHtmlToText(html || ""));
          }
        } finally {
          if (!cancelled) setBodyLoading(false);
        }
      } else if (card.entityKind === "list_item" && card.listItem) {
        setBodyLoading(true);
        try {
          const html = await resolveListItemContent(card.listItem);
          if (!cancelled) {
            setBodyDraft(stripHtmlToText(html || ""));
          }
        } finally {
          if (!cancelled) setBodyLoading(false);
        }
      } else if (card.entityKind === "entry" && card.entry) {
        setBodyDraft(stripHtmlToText(card.entry.content || ""));
        setBodyLoading(false);
      } else if (card.entityKind === "habit" && card.habit) {
        setBodyDraft(card.habit.purpose || "");
        setBodyLoading(false);
      } else if (card.entityKind === "contact" && card.contact) {
        setBodyLoading(true);
        try {
          const html = await resolveContactBio(card.contact);
          if (!cancelled) {
            setBodyDraft(stripHtmlToText(html || ""));
          }
        } finally {
          if (!cancelled) setBodyLoading(false);
        }
      } else {
        setBodyDraft(card.excerpt || "");
        setBodyLoading(false);
      }
    };
    void loadBody();

    return () => {
      cancelled = true;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [card.entityKind, card.entityId]);

  const sameVibeItems = useMemo(
    () => computeSameVibeItems(card, allCardsPool, 8),
    [card, allCardsPool],
  );

  const scheduleBodySave = (nextPlain: string) => {
    setBodyDraft(nextPlain);
    setBodyDirty(true);
    setSaveState("saving");
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    const entityKey = `${card.entityKind}:${card.entityId}`;
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      if (latestEntityKeyRef.current !== entityKey) return;
      const html = plainTextToHtmlParagraphs(nextPlain);
      if (card.entityKind === "note" && card.note) {
        const derived = computeEntryDerivedFields(html);
        const shouldExt = shouldExternalizeEntryBody(card.note.type, html);
        void saveNoteBody(card.note.id, html, derived.contentPreview);
        onUpdateEntry(card.note.id, {
          content: shouldExt ? "" : html,
          bodyExternalized: shouldExt,
          contentPreview: derived.contentPreview,
          wordCount: derived.wordCount,
        });
      } else if (card.entityKind === "list_item" && card.listItem) {
        const derived = computeListItemDerivedFields(html);
        const shouldExt = shouldExternalizeListItemBody(html);
        void saveListItemBody(card.listItem.id, html, derived.contentPreview);
        onUpdateListItem(card.listItem.id, {
          content: shouldExt ? "" : html,
          bodyExternalized: shouldExt,
          contentPreview: derived.contentPreview,
          wordCount: derived.wordCount,
        });
      } else if (card.entityKind === "entry" && card.entry) {
        onUpdateEntry(card.entry.id, { content: html });
      } else if (card.entityKind === "habit" && card.habit) {
        onUpdateHabit(card.habit.id, { purpose: nextPlain });
      } else if (card.entityKind === "contact" && card.contact) {
        const derived = computeContactBioDerivedFields(html);
        const shouldExt = shouldExternalizeContactBio(html);
        void saveContactBody(card.contact.id, html, derived.bioPreview);
        onUpdateContact(card.contact.id, {
          bioHtml: shouldExt ? "" : html,
          bodyExternalized: shouldExt,
          bioPreview: derived.bioPreview,
          bioWordCount: derived.bioWordCount,
        });
      }
      setBodyDirty(false);
      setSaveState("saved");
    }, 380);
  };

  const commitTitle = () => {
    const clean = titleDraft.trim();
    if (!clean || clean === card.title) return;
    if (card.entityKind === "note" && card.note) {
      onUpdateEntry(card.note.id, { title: clean });
    } else if (card.entityKind === "list_item" && card.listItem) {
      onUpdateListItem(card.listItem.id, { title: clean });
    } else if (card.entityKind === "entry" && card.entry) {
      onUpdateEntry(card.entry.id, { title: clean });
    } else if (card.entityKind === "habit" && card.habit) {
      onUpdateHabit(card.habit.id, { title: clean });
    }
  };

  const isTitleEditable =
    card.entityKind === "note" ||
    card.entityKind === "list_item" ||
    card.entityKind === "entry" ||
    card.entityKind === "habit";

  const isBodyEditable =
    card.entityKind === "note" ||
    card.entityKind === "list_item" ||
    card.entityKind === "entry" ||
    card.entityKind === "habit" ||
    card.entityKind === "contact";

  const canEditTags =
    card.entityKind === "note" ||
    card.entityKind === "list_item" ||
    card.entityKind === "entry" ||
    card.entityKind === "contact";

  const addTag = (raw: string) => {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean) return;
    if (card.tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTagInput("");
      return;
    }
    const next = [...card.tags, clean];
    if (card.entityKind === "note" && card.note) {
      onUpdateEntry(card.note.id, { tags: next });
    } else if (card.entityKind === "list_item" && card.listItem) {
      onUpdateListItem(card.listItem.id, { tags: next });
    } else if (card.entityKind === "entry" && card.entry) {
      onUpdateEntry(card.entry.id, { tags: next });
    } else if (card.entityKind === "contact" && card.contact) {
      onUpdateContact(card.contact.id, { tags: next });
    }
    setTagInput("");
  };

  const removeTag = (tagToRemove: string) => {
    const next = card.tags.filter((t) => t !== tagToRemove);
    if (card.entityKind === "note" && card.note) {
      onUpdateEntry(card.note.id, { tags: next });
    } else if (card.entityKind === "list_item" && card.listItem) {
      onUpdateListItem(card.listItem.id, { tags: next });
    } else if (card.entityKind === "entry" && card.entry) {
      onUpdateEntry(card.entry.id, { tags: next });
    } else if (card.entityKind === "contact" && card.contact) {
      onUpdateContact(card.contact.id, { tags: next });
    }
  };

  const handleTogglePin = () => {
    if (card.entityKind === "note" && card.note) {
      onUpdateEntry(card.note.id, { pinned: !card.note.pinned });
    } else if (card.entityKind === "list_item" && card.listItem) {
      onUpdateListItem(card.listItem.id, { coreProof: !card.listItem.coreProof });
    } else if (card.entityKind === "entry" && card.entry) {
      onUpdateEntry(card.entry.id, { pinned: !card.entry.pinned });
    } else if (card.entityKind === "contact" && card.contact) {
      onUpdateContact(card.contact.id, { favorite: !card.contact.favorite });
    }
  };

  const canPin =
    card.entityKind === "note" ||
    card.entityKind === "list_item" ||
    card.entityKind === "entry" ||
    card.entityKind === "contact";

  const notebooks = workspace.noteNotebooks || [];
  const lists = workspace.lists || [];
  const domain = extractDomainLabel(urlDraft || card.url);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Header Bar */}
      <div
        className={`flex items-center justify-between gap-2 border-b shrink-0 ${
          variant === "drawer" ? "px-4 py-3" : "px-6 py-3"
        }`}
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-canvas)",
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          {canGoBack && onGoBack && (
            <button
              type="button"
              onClick={onGoBack}
              aria-label="Back to previous item"
              title="Back"
              className="w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <span
            className="text-xs font-medium truncate"
            style={{ color: "var(--text-muted)" }}
          >
            {card.typeLabel}
            {card.updatedAtMs > 0 && ` · ${formatRelativeDate(card.updatedAtMs)}`}
            {saveState === "saving" && " · Saving…"}
            {saveState === "saved" && !bodyDirty && " · Saved"}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {canPin && (
            <button
              type="button"
              onClick={handleTogglePin}
              aria-label={card.pinned ? "Unpin" : "Pin"}
              title={card.pinned ? "Unpin" : "Pin"}
              className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: card.pinned
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                backgroundColor: card.pinned
                  ? "var(--accent-soft)"
                  : "transparent",
                color: card.pinned ? "var(--accent)" : "var(--text-secondary)",
              }}
            >
              {card.entityKind === "contact" ? (
                <Star className="w-3.5 h-3.5" />
              ) : (
                <Pin className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {/* Open as an internal tab inside Search View */}
          {variant === "drawer" && onOpenInTab && (
            <button
              type="button"
              onClick={() => onOpenInTab(card)}
              aria-label="Open in new tab"
              title="Open in new tab"
              className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <PanelTop className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Minimal icon-only "Open in [View]" button per user request */}
          <button
            type="button"
            onClick={() => onJumpToView(card)}
            aria-label={`Open in ${card.viewLabel}`}
            title={`Open in ${card.viewLabel}`}
            className="w-8 h-8 rounded-lg flex items-center justify-center cursor-pointer transition-colors"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-contrast, #ffffff)",
            }}
          >
            <ArrowUpRight className="w-4 h-4" />
          </button>

          {variant === "drawer" && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close peek drawer"
              title="Close (Esc)"
              className="w-8 h-8 rounded-lg border flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-secondary)",
              }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Content */}
      <div
        className={`flex-1 overflow-y-auto min-h-0 ${
          variant === "drawer" ? "p-5" : "px-6 py-8"
        }`}
      >
        <div
          className={
            variant === "tab"
              ? "max-w-3xl mx-auto flex flex-col gap-6"
              : "flex flex-col gap-5"
          }
        >
          {/* Optional Book Cover Preview */}
          {(card.entityKind === "book" || card.entityKind === "highlight") &&
            resolvedBookCover && (
              <div className="w-28 aspect-[3/4] rounded-lg overflow-hidden border" style={{ borderColor: "var(--border-subtle)" }}>
                <img
                  src={resolvedBookCover}
                  alt={card.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

          {/* Optional Task Quick Complete */}
          {card.entityKind === "entry" && card.entry?.type === "task" && (
            <button
              type="button"
              onClick={() => onToggleEntryCompleted(card.entry!.id)}
              className="self-start inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors"
              style={{
                borderColor: card.completed
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                backgroundColor: card.completed
                  ? "var(--accent-soft)"
                  : "var(--bg-surface)",
                color: card.completed
                  ? "var(--accent)"
                  : "var(--text-primary)",
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{card.completed ? "Completed" : "Mark complete"}</span>
            </button>
          )}

          {/* Title */}
          {isTitleEditable ? (
            <input
              type="text"
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.currentTarget.blur();
                }
              }}
              placeholder="Untitled"
              className={`w-full bg-transparent font-semibold tracking-tight focus:outline-none ${
                variant === "tab" ? "text-2xl" : "text-xl"
              }`}
              style={{ color: "var(--text-primary)" }}
            />
          ) : (
            <h2
              className={`font-semibold tracking-tight ${
                variant === "tab" ? "text-2xl" : "text-xl"
              }`}
              style={{ color: "var(--text-primary)" }}
            >
              {card.title}
            </h2>
          )}

          {/* Highlight Quote Block */}
          {card.quote && (
            <blockquote
              className="p-4 rounded-xl border text-[15px] leading-relaxed font-serif"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
                color: "var(--text-primary)",
              }}
            >
              “{card.quote}”
              {card.bookAuthor && (
                <footer
                  className="mt-2 text-xs font-sans"
                  style={{ color: "var(--text-muted)" }}
                >
                  — {card.bookAuthor}
                </footer>
              )}
            </blockquote>
          )}

          {/* Structured Editable Metadata */}
          {card.entityKind === "note" && card.note && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Notebook
                </span>
                <select
                  value={card.note.notebookId || ""}
                  onChange={(e) =>
                    onUpdateEntry(card.note!.id, {
                      notebookId: e.target.value || null,
                    })
                  }
                  className="h-9 px-2.5 rounded-lg border text-xs bg-transparent cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                  }}
                >
                  <option value="">Unfiled</option>
                  {notebooks.map((nb) => (
                    <option key={nb.id} value={nb.id}>
                      {nb.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  Status
                </span>
                <select
                  value={card.note.noteStatus || "active"}
                  onChange={(e) =>
                    onUpdateEntry(card.note!.id, {
                      noteStatus: e.target.value as NoteStatus,
                    })
                  }
                  className="h-9 px-2.5 rounded-lg border text-xs bg-transparent cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  style={{
                    borderColor: "var(--border-subtle)",
                    backgroundColor: "var(--bg-surface)",
                    color: "var(--text-primary)",
                  }}
                >
                  {NOTE_STATUS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {card.entityKind === "list_item" && card.listItem && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    List
                  </span>
                  <select
                    value={card.listItem.listId}
                    onChange={(e) =>
                      onUpdateListItem(card.listItem!.id, {
                        listId: e.target.value,
                      })
                    }
                    className="h-9 px-2.5 rounded-lg border text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {lists.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.title}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="flex flex-col gap-1">
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Status
                  </span>
                  <select
                    value={card.listItem.status}
                    onChange={(e) =>
                      onUpdateListItem(card.listItem!.id, {
                        status: e.target.value as ListItemStatus,
                        completedAt:
                          e.target.value === "done"
                            ? new Date().toISOString()
                            : null,
                      })
                    }
                    className="h-9 px-2.5 rounded-lg border text-xs cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {LIST_STATUS_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="flex flex-col gap-1">
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Provider / Author
                  </span>
                  <input
                    type="text"
                    value={providerDraft}
                    onChange={(e) => setProviderDraft(e.target.value)}
                    onBlur={() =>
                      onUpdateListItem(card.listItem!.id, {
                        provider: providerDraft.trim() || undefined,
                      })
                    }
                    placeholder="e.g. YouTube, Substack"
                    className="h-9 px-2.5 rounded-lg border text-xs focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                </label>

                <label className="flex flex-col gap-1">
                  <span
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Resource type
                  </span>
                  <input
                    type="text"
                    value={resourceTypeDraft}
                    onChange={(e) => setResourceTypeDraft(e.target.value)}
                    onBlur={() =>
                      onUpdateListItem(card.listItem!.id, {
                        resourceType: resourceTypeDraft.trim() || undefined,
                      })
                    }
                    placeholder="e.g. Article, Course, Video"
                    className="h-9 px-2.5 rounded-lg border text-xs focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                </label>
              </div>

              <div className="flex flex-col gap-1">
                <span
                  className="text-[11px] font-medium"
                  style={{ color: "var(--text-muted)" }}
                >
                  URL
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={urlDraft}
                    onChange={(e) => setUrlDraft(e.target.value)}
                    onBlur={() =>
                      onUpdateListItem(card.listItem!.id, {
                        url: urlDraft.trim() || undefined,
                      })
                    }
                    placeholder="https://..."
                    className="flex-1 h-9 px-2.5 rounded-lg border text-xs focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface)",
                      color: "var(--text-primary)",
                    }}
                  />
                  {urlDraft.trim() && (
                    <a
                      href={
                        /^https?:\/\//i.test(urlDraft.trim())
                          ? urlDraft.trim()
                          : `https://${urlDraft.trim()}`
                      }
                      target="_blank"
                      rel="noopener noreferrer"
                      title={domain || "Open URL"}
                      aria-label="Open external URL"
                      className="w-9 h-9 rounded-lg border flex items-center justify-center shrink-0 transition-colors hover:bg-[var(--bg-surface-hover)]"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Editable Tags */}
          {canEditTags && (
            <div className="flex flex-col gap-2">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Tags
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {card.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => removeTag(tag)}
                    title={`Remove #${tag}`}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      backgroundColor: "var(--bg-surface-subtle)",
                      color: "var(--text-secondary)",
                    }}
                  >
                    <span>#{tag}</span>
                    <X className="w-3 h-3 opacity-60" />
                  </button>
                ))}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    addTag(tagInput);
                  }}
                  className="inline-flex items-center"
                >
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    placeholder="+ Add tag"
                    className="w-24 h-7 px-2 rounded-md border text-xs bg-transparent focus:outline-none focus-visible:border-[var(--accent)]"
                    style={{
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  />
                  {tagInput.trim() && (
                    <button
                      type="submit"
                      aria-label="Add tag"
                      className="ml-1 w-7 h-7 rounded-md border flex items-center justify-center cursor-pointer"
                      style={{
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-secondary)",
                      }}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  )}
                </form>
              </div>
            </div>
          )}

          {/* Editable Body / Notes Area */}
          {isBodyEditable ? (
            <div className="flex flex-col gap-1.5">
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                {card.entityKind === "contact"
                  ? "Bio & Notes"
                  : card.entityKind === "habit"
                    ? "Purpose"
                    : "Notes"}
              </span>
              {bodyLoading ? (
                <div
                  className="h-44 rounded-xl border animate-pulse"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              ) : (
                <textarea
                  value={bodyDraft}
                  onChange={(e) => scheduleBodySave(e.target.value)}
                  rows={variant === "tab" ? 14 : 9}
                  placeholder="Write your thoughts…"
                  className="w-full p-3.5 rounded-xl border text-sm leading-relaxed resize-y focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                    color: "var(--text-primary)",
                  }}
                />
              )}
            </div>
          ) : (
            card.excerpt && (
              <div
                className="text-sm leading-relaxed whitespace-pre-wrap"
                style={{ color: "var(--text-secondary)" }}
              >
                {card.excerpt}
              </div>
            )
          )}

          {/* Unboxed Context Summary for Read-Only Specialized Types */}
          {!isBodyEditable && card.sourceLabel && (
            <div
              className="text-xs flex flex-wrap items-center gap-x-2 gap-y-1 pt-2 border-t"
              style={{
                borderColor: "var(--border-subtle)",
                color: "var(--text-muted)",
              }}
            >
              <span>Source: {card.sourceLabel}</span>
              {card.statusLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{card.statusLabel}</span>
                </>
              )}
            </div>
          )}

          {/* Same Vibe / Related Items */}
          <section
            className="pt-5 border-t flex flex-col gap-3"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <div className="flex items-center justify-between">
              <h3
                className="text-xs font-semibold"
                style={{ color: "var(--text-primary)" }}
              >
                Same Vibe
              </h3>
              <span
                className="text-[11px] tabular-nums"
                style={{ color: "var(--text-muted)" }}
              >
                {sameVibeItems.length} related
              </span>
            </div>

            {sameVibeItems.length === 0 ? (
              <p
                className="text-xs leading-relaxed"
                style={{ color: "var(--text-muted)" }}
              >
                Add shared tags or link notes and list items to surface related
                thoughts here.
              </p>
            ) : (
              <div
                className={
                  variant === "tab"
                    ? "grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                    : "flex flex-col gap-2"
                }
              >
                {sameVibeItems.map((match) => (
                  <div
                    key={`${match.card.entityKind}:${match.card.entityId}`}
                    className="group flex items-center justify-between gap-2 p-2.5 rounded-lg border transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{
                      backgroundColor: "var(--bg-surface)",
                      borderColor: "var(--border-subtle)",
                    }}
                    onClick={() => onSelectRelated(match.card)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        onSelectRelated(match.card);
                      }
                    }}
                  >
                    <div className="min-w-0 flex-1">
                      <div
                        className="text-xs font-medium truncate"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {match.card.title}
                      </div>
                      <div
                        className="text-[11px] truncate"
                        style={{ color: "var(--text-muted)" }}
                      >
                        {match.card.typeLabel} · {match.reason}
                      </div>
                    </div>
                    {onOpenInTab && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenInTab(match.card);
                        }}
                        title="Open in new tab"
                        aria-label={`Open ${match.card.title} in new tab`}
                        className="w-6 h-6 rounded flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        <PanelTop className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
