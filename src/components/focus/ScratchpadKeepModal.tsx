import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Check,
  CheckSquare,
  Copy,
  ListTodo,
  MoreVertical,
  Palette,
  Pin,
  Plus,
  Send,
  Tag,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { ScratchpadCard } from "../../types";
import { BACK_PRIORITY, useBackHandler } from "../../utils/androidBackNav";
import { formatTime } from "../../utils/date";
import { ScratchpadEditor } from "./ScratchpadEditor";
import {
  hasPromotableScratchpadContent,
  isChecklistContent,
  normalizeScratchpadLabel,
  SCRATCHPAD_DARK,
  SCRATCHPAD_LIGHT,
  toggleChecklistConversion,
} from "./scratchpadUtils";

export type ScratchpadModalSession =
  | {
      mode: "edit";
      cardId: string;
    }
  | {
      mode: "create";
      initialChecklist?: boolean;
      initialPinned?: boolean;
      initialPaletteIndex?: number;
      initialLabels?: string[];
    };

interface ScratchpadKeepModalProps {
  session: ScratchpadModalSession | null;
  cards: ScratchpadCard[];
  allLabels: string[];
  isDark: boolean;
  timeFormat: "12h" | "24h";
  onClose: () => void;
  onCreateScratchpad: (
    paletteIndex: number,
    initial: Partial<
      Pick<
        ScratchpadCard,
        "title" | "content" | "pinned" | "archived" | "labels"
      >
    >,
  ) => ScratchpadCard;
  onUpdateScratchpad: (id: string, patch: Partial<ScratchpadCard>) => void;
  onDeleteScratchpad: (id: string) => void;
  onDuplicateScratchpad: (id: string) => ScratchpadCard[];
  onPromoteToXActive: (id: string) => void;
  onPromoteToTimeline: (id: string) => void;
}

export const ScratchpadKeepModal: React.FC<ScratchpadKeepModalProps> = ({
  session,
  cards,
  allLabels,
  isDark,
  timeFormat,
  onClose,
  onCreateScratchpad,
  onUpdateScratchpad,
  onDeleteScratchpad,
  onDuplicateScratchpad,
  onPromoteToXActive,
  onPromoteToTimeline,
}) => {
  const palette = isDark ? SCRATCHPAD_DARK : SCRATCHPAD_LIGHT;
  const open = session !== null;

  const existingCard = useMemo(() => {
    if (!session || session.mode !== "edit") return null;
    return cards.find((c) => c.id === session.cardId) ?? null;
  }, [session, cards]);

  const [draftTitle, setDraftTitle] = useState("");
  const [draftContent, setDraftContent] = useState("");
  const [draftPaletteIndex, setDraftPaletteIndex] = useState(0);
  const [draftPinned, setDraftPinned] = useState(false);
  const [draftArchived, setDraftArchived] = useState(false);
  const [draftLabels, setDraftLabels] = useState<string[]>([]);

  const [activePopover, setActivePopover] = useState<
    "color" | "labels" | "more" | null
  >(null);
  const [labelSearch, setLabelSearch] = useState("");
  const createdCardIdRef = useRef<string | null>(null);
  const titleInputRef = useRef<HTMLInputElement | null>(null);
  const popoverRootRef = useRef<HTMLDivElement | null>(null);

  // Sync local state whenever a new modal session opens
  useEffect(() => {
    if (!session) {
      createdCardIdRef.current = null;
      setActivePopover(null);
      setLabelSearch("");
      return;
    }

    setActivePopover(null);
    setLabelSearch("");
    createdCardIdRef.current = null;

    if (session.mode === "edit") {
      const card = cards.find((c) => c.id === session.cardId);
      if (card) {
        setDraftTitle(card.title ?? "");
        setDraftContent(card.content);
        setDraftPaletteIndex(card.paletteIndex ?? 0);
        setDraftPinned(Boolean(card.pinned));
        setDraftArchived(Boolean(card.archived));
        setDraftLabels(card.labels ?? []);
      }
    } else {
      setDraftTitle("");
      setDraftContent(session.initialChecklist ? "- [ ] " : "");
      setDraftPaletteIndex(session.initialPaletteIndex ?? 0);
      setDraftPinned(Boolean(session.initialPinned));
      setDraftArchived(false);
      setDraftLabels(session.initialLabels ?? []);
      window.setTimeout(() => {
        if (!session.initialChecklist) {
          titleInputRef.current?.focus();
        }
      }, 40);
    }
    // Only reset on session identity change, not every card mutation
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  // If the edited card was deleted externally, close gracefully
  useEffect(() => {
    if (session?.mode === "edit" && !existingCard) {
      onClose();
    }
  }, [session, existingCard, onClose]);

  // Close inner popovers on outside click
  useEffect(() => {
    if (!activePopover) return;
    const onPointerDown = (e: MouseEvent | TouchEvent) => {
      if (
        popoverRootRef.current &&
        !popoverRootRef.current.contains(e.target as Node)
      ) {
        setActivePopover(null);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("touchstart", onPointerDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("touchstart", onPointerDown);
    };
  }, [activePopover]);

  const commitDraftIfNeeded = useCallback((): string | null => {
    if (!session) return null;
    if (session.mode === "edit") return session.cardId;
    if (createdCardIdRef.current) return createdCardIdRef.current;

    const cleanTitle = draftTitle.trim();
    const hasContent = draftContent.trim().length > 0 && draftContent !== "- [ ] ";
    const hasLabels = draftLabels.length > 0;
    if (!cleanTitle && !hasContent && !hasLabels) {
      return null;
    }

    const created = onCreateScratchpad(draftPaletteIndex, {
      title: cleanTitle || undefined,
      content: draftContent,
      pinned: draftPinned,
      archived: draftArchived || undefined,
      labels: draftLabels.length > 0 ? draftLabels : undefined,
    });
    createdCardIdRef.current = created.id;
    return created.id;
  }, [
    session,
    draftTitle,
    draftContent,
    draftPaletteIndex,
    draftPinned,
    draftArchived,
    draftLabels,
    onCreateScratchpad,
  ]);

  const handleClose = useCallback(() => {
    commitDraftIfNeeded();
    setActivePopover(null);
    onClose();
  }, [commitDraftIfNeeded, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (activePopover) {
          setActivePopover(null);
        } else {
          handleClose();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, activePopover, handleClose]);

  useBackHandler(
    open && activePopover !== null,
    BACK_PRIORITY.POPOVER,
    () => {
      setActivePopover(null);
    },
  );

  useBackHandler(open, BACK_PRIORITY.MODAL, () => {
    handleClose();
  });

  const applyFieldPatch = useCallback(
    (patch: Partial<ScratchpadCard>) => {
      if (session?.mode === "edit") {
        onUpdateScratchpad(session.cardId, patch);
      } else if (createdCardIdRef.current) {
        onUpdateScratchpad(createdCardIdRef.current, patch);
      }
    },
    [session, onUpdateScratchpad],
  );

  const handleTitleChange = (nextTitle: string) => {
    setDraftTitle(nextTitle);
    applyFieldPatch({
      title: nextTitle.trim() ? nextTitle : undefined,
    });
  };

  const handleContentChange = (nextContent: string) => {
    setDraftContent(nextContent);
    applyFieldPatch({ content: nextContent });
  };

  const handlePaletteSelect = (idx: number) => {
    setDraftPaletteIndex(idx);
    applyFieldPatch({ paletteIndex: idx });
    setActivePopover(null);
  };

  const handleTogglePinned = () => {
    const nextPinned = !draftPinned;
    const nextArchived = nextPinned ? false : draftArchived;
    setDraftPinned(nextPinned);
    if (nextPinned) setDraftArchived(false);
    applyFieldPatch({
      pinned: nextPinned,
      archived: nextArchived ? true : undefined,
    });
  };

  const handleToggleArchived = () => {
    const nextArchived = !draftArchived;
    const nextPinned = nextArchived ? false : draftPinned;
    setDraftArchived(nextArchived);
    if (nextArchived) setDraftPinned(false);
    applyFieldPatch({
      archived: nextArchived ? true : undefined,
      pinned: nextPinned,
    });
    if (session?.mode === "edit") {
      setActivePopover(null);
      onClose();
    }
  };

  const handleToggleLabel = (rawLabel: string) => {
    const clean = normalizeScratchpadLabel(rawLabel);
    if (!clean) return;
    const exists = draftLabels.includes(clean);
    const nextLabels = exists
      ? draftLabels.filter((l) => l !== clean)
      : [...draftLabels, clean];
    setDraftLabels(nextLabels);
    applyFieldPatch({
      labels: nextLabels.length > 0 ? nextLabels : undefined,
    });
  };

  const handleToggleChecklist = () => {
    const next = toggleChecklistConversion(draftContent);
    setDraftContent(next);
    applyFieldPatch({ content: next });
    setActivePopover(null);
  };

  const handleMakeCopy = () => {
    const id = commitDraftIfNeeded();
    if (!id) {
      onCreateScratchpad(draftPaletteIndex, {
        title: draftTitle.trim() || undefined,
        content: draftContent,
        pinned: false,
        labels: draftLabels.length > 0 ? draftLabels : undefined,
      });
    } else {
      onDuplicateScratchpad(id);
    }
    setActivePopover(null);
    onClose();
  };

  const handlePromoteXActive = () => {
    const id = commitDraftIfNeeded();
    if (!id) return;
    setActivePopover(null);
    onClose();
    onPromoteToXActive(id);
  };

  const handlePromoteTimeline = () => {
    const id = commitDraftIfNeeded();
    if (!id) return;
    setActivePopover(null);
    onClose();
    onPromoteToTimeline(id);
  };

  const handleDelete = () => {
    if (session?.mode === "edit") {
      onDeleteScratchpad(session.cardId);
    } else if (createdCardIdRef.current) {
      onDeleteScratchpad(createdCardIdRef.current);
    }
    setActivePopover(null);
    onClose();
  };

  const mergedLabelOptions = useMemo(() => {
    const set = new Set([...allLabels, ...draftLabels]);
    const q = labelSearch.trim().toLowerCase();
    return Array.from(set)
      .sort((a, b) => a.localeCompare(b))
      .filter((l) => !q || l.toLowerCase().includes(q));
  }, [allLabels, draftLabels, labelSearch]);

  const cleanNewLabel = normalizeScratchpadLabel(labelSearch);
  const canCreateNewLabel =
    cleanNewLabel.length > 0 &&
    !allLabels.some((l) => l.toLowerCase() === cleanNewLabel.toLowerCase()) &&
    !draftLabels.some((l) => l.toLowerCase() === cleanNewLabel.toLowerCase());

  if (!open) return null;

  const pal =
    palette[
      ((draftPaletteIndex % palette.length) + palette.length) % palette.length
    ];
  const hasChecklist = isChecklistContent(draftContent);
  const canPromote = hasPromotableScratchpadContent({
    title: draftTitle,
    content: draftContent,
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-stretch sm:items-center justify-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={session.mode === "create" ? "New sticky note" : "Edit sticky note"}
    >
      {/* Backdrop (desktop only visually, full-screen on mobile) */}
      <div
        className="hidden sm:block fixed inset-0 bg-black/50 backdrop-blur-[2px]"
        onClick={handleClose}
      />

      {/* Modal / Mobile Full-Screen Container */}
      <div
        className="relative z-10 w-full h-full sm:h-auto sm:max-w-xl sm:max-h-[85vh] sm:rounded-2xl sm:border sm:shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: pal.bg,
          borderColor: pal.border,
          color: pal.text,
        }}
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-3 sm:px-4 py-2.5 sm:py-3 border-b border-black/10 dark:border-white/10 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleClose}
              className="sm:hidden h-10 w-10 -ml-1 rounded-xl flex items-center justify-center hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Back"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <span className="text-xs font-medium opacity-70 pl-1 sm:pl-0">
              {session.mode === "create"
                ? "New note"
                : draftArchived
                  ? "Archived note"
                  : draftPinned
                    ? "Pinned note"
                    : "Note"}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleTogglePinned}
              className={`h-10 w-10 sm:h-8 sm:w-8 rounded-xl sm:rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                draftPinned
                  ? "bg-black/15 dark:bg-white/15 opacity-100"
                  : "opacity-65 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10"
              }`}
              title={draftPinned ? "Unpin note" : "Pin note"}
              aria-label={draftPinned ? "Unpin note" : "Pin note"}
              aria-pressed={draftPinned}
            >
              <Pin className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleToggleArchived}
              className={`h-10 w-10 sm:h-8 sm:w-8 rounded-xl sm:rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                draftArchived
                  ? "bg-black/15 dark:bg-white/15 opacity-100"
                  : "opacity-65 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10"
              }`}
              title={draftArchived ? "Unarchive note" : "Archive note"}
              aria-label={draftArchived ? "Unarchive note" : "Archive note"}
              aria-pressed={draftArchived}
            >
              {draftArchived ? (
                <ArchiveRestore className="w-4 h-4" />
              ) : (
                <Archive className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={handleClose}
              className="hidden sm:flex h-8 w-8 rounded-lg items-center justify-center opacity-70 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
              aria-label="Close note"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Editable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-5 py-3.5 sm:py-4 space-y-3">
          <input
            ref={titleInputRef}
            type="text"
            value={draftTitle}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Title"
            className="w-full bg-transparent outline-none font-display text-base sm:text-lg font-semibold tracking-tight placeholder:opacity-45"
            style={{ color: pal.text }}
          />

          <ScratchpadEditor
            minRows={8}
            value={draftContent}
            onChange={handleContentChange}
            placeholder="Take a note..."
            className="text-sm sm:text-[15px] leading-relaxed"
            textColor={pal.text}
            bgColor={pal.bg}
          />

          {/* Labels Chips */}
          {draftLabels.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2">
              {draftLabels.map((lbl) => (
                <span
                  key={lbl}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-lg text-xs font-medium"
                  style={{
                    backgroundColor: isDark
                      ? "rgba(255,255,255,0.1)"
                      : "rgba(0,0,0,0.07)",
                    color: pal.text,
                  }}
                >
                  <span>{lbl}</span>
                  <button
                    type="button"
                    onClick={() => handleToggleLabel(lbl)}
                    className="w-4 h-4 rounded-full inline-flex items-center justify-center opacity-65 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
                    aria-label={`Remove label ${lbl}`}
                  >
                    <X className="w-2.5 h-2.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Bottom Keep Action Bar + Popovers */}
        <div
          ref={popoverRootRef}
          className="relative border-t border-black/10 dark:border-white/10 px-3 sm:px-4 py-2 shrink-0"
        >
          {/* Color Palette Popover */}
          {activePopover === "color" && (
            <div
              className="absolute bottom-full left-3 mb-2 z-20 rounded-xl border p-2.5 shadow-xl flex items-center gap-2"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              {palette.map((sw, idx) => {
                const selected = draftPaletteIndex % palette.length === idx;
                return (
                  <button
                    key={sw.name}
                    type="button"
                    onClick={() => handlePaletteSelect(idx)}
                    className="w-8 h-8 rounded-full border-2 flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                    style={{
                      backgroundColor: sw.bg,
                      borderColor: selected ? "var(--accent)" : sw.border,
                      color: sw.text,
                    }}
                    title={sw.name}
                    aria-label={`${sw.name} color`}
                  >
                    {selected && <Check className="w-3.5 h-3.5" strokeWidth={2.5} />}
                  </button>
                );
              })}
            </div>
          )}

          {/* Dedicated Scratchpad Labels Picker Popover */}
          {activePopover === "labels" && (
            <div
              className="absolute bottom-full left-3 sm:left-12 mb-2 z-20 w-64 rounded-xl border shadow-xl overflow-hidden flex flex-col max-h-72"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              <div
                className="px-3 py-2 border-b flex items-center gap-2"
                style={{ borderColor: "var(--border-subtle)" }}
              >
                <Tag
                  className="w-3.5 h-3.5 shrink-0"
                  style={{ color: "var(--text-muted)" }}
                />
                <input
                  type="text"
                  value={labelSearch}
                  onChange={(e) => setLabelSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && canCreateNewLabel) {
                      e.preventDefault();
                      handleToggleLabel(cleanNewLabel);
                      setLabelSearch("");
                    }
                  }}
                  placeholder="Enter label name..."
                  autoFocus
                  className="flex-1 min-w-0 bg-transparent outline-none text-xs"
                  style={{ color: "var(--text-primary)" }}
                />
              </div>

              <div className="overflow-y-auto p-1.5 space-y-0.5">
                {mergedLabelOptions.map((lbl) => {
                  const checked = draftLabels.includes(lbl);
                  return (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => handleToggleLabel(lbl)}
                      className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-left text-xs flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    >
                      <span
                        className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: checked
                            ? "var(--accent)"
                            : "transparent",
                          borderColor: checked
                            ? "var(--accent)"
                            : "var(--border-strong)",
                          color: "var(--accent-fg)",
                        }}
                      >
                        {checked && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                      </span>
                      <span className="truncate">{lbl}</span>
                    </button>
                  );
                })}

                {canCreateNewLabel && (
                  <button
                    type="button"
                    onClick={() => {
                      handleToggleLabel(cleanNewLabel);
                      setLabelSearch("");
                    }}
                    className="w-full min-h-[36px] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    <Plus className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Create &ldquo;{cleanNewLabel}&rdquo;</span>
                  </button>
                )}

                {mergedLabelOptions.length === 0 && !canCreateNewLabel && (
                  <p
                    className="px-2.5 py-2 text-xs"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Type a name to create a label.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* More Actions Popover */}
          {activePopover === "more" && (
            <div
              className="absolute bottom-full right-3 sm:right-auto sm:left-36 mb-2 z-20 w-52 rounded-xl border shadow-xl p-1.5 space-y-0.5"
              style={{
                backgroundColor: "var(--bg-elevated)",
                borderColor: "var(--border-strong)",
                color: "var(--text-primary)",
              }}
            >
              <button
                type="button"
                onClick={handleMakeCopy}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 shrink-0 opacity-75" />
                <span>Make a copy</span>
              </button>

              {canPromote && (
                <>
                  <button
                    type="button"
                    onClick={handlePromoteXActive}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <Target className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>Promote to X-Active</span>
                  </button>
                  <button
                    type="button"
                    onClick={handlePromoteTimeline}
                    className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5 shrink-0 opacity-75" />
                    <span>Send to Timeline Note</span>
                  </button>
                </>
              )}

              <div
                className="my-1 border-t"
                style={{ borderColor: "var(--border-subtle)" }}
              />

              <button
                type="button"
                onClick={handleDelete}
                className="w-full min-h-[38px] px-2.5 py-1.5 rounded-lg text-left text-xs font-medium flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--danger)" }}
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>Delete note</span>
              </button>
            </div>
          )}

          {/* Action Row */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-0.5 sm:gap-1">
              <button
                type="button"
                onClick={() =>
                  setActivePopover((p) => (p === "color" ? null : "color"))
                }
                className={`h-10 w-10 sm:h-8 sm:w-8 rounded-xl sm:rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  activePopover === "color"
                    ? "bg-black/15 dark:bg-white/15 opacity-100"
                    : "opacity-75 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10"
                }`}
                title="Change color"
                aria-label="Change color"
              >
                <Palette className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setActivePopover((p) => (p === "labels" ? null : "labels"))
                }
                className={`h-10 w-10 sm:h-8 sm:w-8 rounded-xl sm:rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  activePopover === "labels"
                    ? "bg-black/15 dark:bg-white/15 opacity-100"
                    : "opacity-75 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10"
                }`}
                title="Labels"
                aria-label="Edit labels"
              >
                <Tag className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={handleToggleChecklist}
                className="h-10 w-10 sm:h-8 sm:w-8 rounded-xl sm:rounded-lg flex items-center justify-center opacity-75 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10 transition-colors cursor-pointer"
                title={
                  hasChecklist ? "Hide checkboxes" : "Convert to checklist"
                }
                aria-label={
                  hasChecklist ? "Hide checkboxes" : "Convert to checklist"
                }
              >
                {hasChecklist ? (
                  <ListTodo className="w-4 h-4" />
                ) : (
                  <CheckSquare className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  setActivePopover((p) => (p === "more" ? null : "more"))
                }
                className={`h-10 w-10 sm:h-8 sm:w-8 rounded-xl sm:rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                  activePopover === "more"
                    ? "bg-black/15 dark:bg-white/15 opacity-100"
                    : "opacity-75 hover:opacity-100 hover:bg-black/10 dark:hover:bg-white/10"
                }`}
                title="More actions"
                aria-label="More note actions"
              >
                <MoreVertical className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {existingCard && (
                <span className="hidden xs:inline text-[11px] font-mono tabular-nums opacity-60">
                  Edited {formatTime(existingCard.updatedAt, timeFormat)}
                </span>
              )}
              <button
                type="button"
                onClick={handleClose}
                className="h-9 sm:h-8 px-3.5 rounded-xl sm:rounded-lg text-xs font-semibold bg-black/12 dark:bg-white/12 hover:bg-black/20 dark:hover:bg-white/20 cursor-pointer"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
