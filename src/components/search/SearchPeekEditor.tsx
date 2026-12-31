import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Editor } from "@tiptap/react";
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Flag,
  FolderKanban,
  Hash,
  Image as ImageIcon,
  Layers,
  Link2,
  ListChecks,
  Maximize2,
  Minimize2,
  PanelTop,
  Pin,
  Play,
  Plus,
  RectangleHorizontal,
  RotateCcw,
  Star,
  UserRound,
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
import { flattenListTree, formatIndentedListOptionLabel } from "../../lib/listTree";
import {
  computeSameVibeItems,
  extractDomainLabel,
  formatRelativeDate,
  type ResolvedSearchCard,
} from "../../lib/searchSpaces";
import {
  buildReaderTypographyStyle,
  DEFAULT_LISTS_EDITOR_DISPLAY_PREFS,
  DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS,
  LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT,
  LISTS_QUICK_EDIT_LAYOUT_PREFS_SYNC_EVENT,
  loadListsEditorDisplayPrefs,
  loadListsQuickEditLayoutPrefs,
  saveListsEditorDisplayPrefs,
  saveListsQuickEditLayoutPrefs,
  type ListsQuickEditLayoutPrefs,
  type ReaderDisplayPrefs,
  type ReaderFontFamily,
} from "../../utils/readerDisplayPrefs";
import { normalizeExternalUrl, openExternalUrlSafely } from "../../utils/listBookLinks";
import { useListItemCover } from "../../utils/listItemCovers";
import { parseYouTubeCourseUrl } from "../../utils/youtube";
import type {
  KansoWorkspace,
  ListItemStatus,
  NoteStatus,
} from "../../types";
import { TiptapEditor } from "../TiptapEditor";
import { KansoDatePopover } from "../ui/KansoDatePicker";
import { CourseYouTubePlayer } from "../lists/CourseYouTubePlayer";

type ListItemPriority = "low" | "medium" | "high" | "urgent";

interface SearchPeekEditorProps {
  card: ResolvedSearchCard;
  allCardsPool: ResolvedSearchCard[];
  workspace: KansoWorkspace;
  variant: "drawer" | "modal" | "tab";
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
  onUpdateContact: (
    id: string,
    patch: Partial<NonNullable<KansoWorkspace["contacts"]>[number]>,
  ) => void;
}

const NOTE_STATUS_OPTIONS: Array<{ value: NoteStatus; label: string; color: string }> = [
  { value: "inbox", label: "Inbox", color: "var(--text-secondary)" },
  { value: "draft", label: "Draft", color: "#f59e0b" },
  { value: "active", label: "Active", color: "var(--accent)" },
  { value: "evergreen", label: "Evergreen", color: "var(--evergreen)" },
  { value: "archived", label: "Archived", color: "var(--text-muted)" },
];

const LIST_STATUS_OPTIONS: Array<{ value: ListItemStatus; label: string; color: string }> = [
  { value: "inbox", label: "Inbox", color: "var(--text-secondary)" },
  { value: "processing", label: "In Progress", color: "var(--accent)" },
  { value: "done", label: "Completed", color: "var(--success)" },
  { value: "evergreen", label: "Evergreen", color: "var(--evergreen)" },
  { value: "maybe-later", label: "Maybe Later", color: "#f59e0b" },
  { value: "dropped", label: "Dropped", color: "var(--danger)" },
];

const PRIORITY_OPTIONS: Array<{ id: ListItemPriority | "none"; label: string; color: string }> = [
  { id: "none", label: "None", color: "var(--text-muted)" },
  { id: "low", label: "Low", color: "#64748b" },
  { id: "medium", label: "Medium", color: "#f59e0b" },
  { id: "high", label: "High", color: "#f97316" },
  { id: "urgent", label: "Urgent", color: "#ef4444" },
];

const RESOURCE_TYPE_SUGGESTIONS = [
  "Article",
  "Documentation",
  "Video",
  "Tool",
  "Paper",
  "Podcast",
  "Guide",
  "Template",
  "Reference",
];

const PaneSectionLabel: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <h3
    className="text-[10.5px] font-semibold uppercase tracking-[0.08em] pb-1.5 select-none"
    style={{ color: "var(--text-muted)" }}
  >
    {children}
  </h3>
);

const RailRow: React.FC<{
  icon: React.ReactNode;
  label: string;
  children: React.ReactNode;
  alignTop?: boolean;
}> = ({ icon, label, children, alignTop = false }) => (
  <div
    className={`flex ${
      alignTop ? "items-start" : "items-center"
    } gap-2.5 py-1 min-h-[32px] text-xs`}
  >
    <div
      className={`w-[88px] shrink-0 flex items-center gap-1.5 select-none ${
        alignTop ? "pt-1.5" : ""
      }`}
      style={{ color: "var(--text-muted)" }}
    >
      <span className="shrink-0 opacity-75">{icon}</span>
      <span className="truncate font-medium">{label}</span>
    </div>
    <div className="flex-1 min-w-0">{children}</div>
  </div>
);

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
  const isModal = variant === "modal" || variant === "drawer";
  const entityKey = `${card.entityKind}:${card.entityId}`;

  const [titleDraft, setTitleDraft] = useState(card.title);
  const [bodyHtml, setBodyHtml] = useState("");
  const [plainBodyDraft, setPlainBodyDraft] = useState("");
  const [bodyLoading, setBodyLoading] = useState(false);
  const [bodyDirty, setBodyDirty] = useState(false);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [tagInput, setTagInput] = useState("");
  const [urlDraft, setUrlDraft] = useState(card.listItem?.url || card.url || "");
  const [providerDraft, setProviderDraft] = useState(card.listItem?.provider || "");
  const [resourceTypeDraft, setResourceTypeDraft] = useState(
    card.listItem?.resourceType || "",
  );
  const [dueDateDraft, setDueDateDraft] = useState(
    card.listItem?.scheduledAt ? card.listItem.scheduledAt.slice(0, 10) : "",
  );
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [sameVibeExpanded, setSameVibeExpanded] = useState(true);
  const [coverImgErrorSrc, setCoverImgErrorSrc] = useState<string | null>(null);
  const [videoActive, setVideoActive] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);

  const [editorDisplayPrefs, setEditorDisplayPrefs] =
    useState<ReaderDisplayPrefs>(loadListsEditorDisplayPrefs);
  const [layoutPrefs, setLayoutPrefs] = useState<ListsQuickEditLayoutPrefs>(
    loadListsQuickEditLayoutPrefs,
  );
  const [typoOpen, setTypoOpen] = useState(false);

  const titleRef = useRef<HTMLTextAreaElement | null>(null);
  const typoRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const latestCardRef = useRef(card);
  latestCardRef.current = card;
  const latestEntityKeyRef = useRef(entityKey);
  latestEntityKeyRef.current = entityKey;
  const pendingHtmlRef = useRef<string | null>(null);
  const pendingPlainRef = useRef<string | null>(null);

  const resolvedBookCover = useResolvedBookCover(card.book?.coverDataUrl);

  const listItemCoverSource = useMemo(
    () =>
      card.entityKind === "list_item" && card.listItem
        ? { id: card.listItem.id, url: urlDraft, coverUrl: card.listItem.coverUrl }
        : { id: "", url: "", coverUrl: "" },
    [card.entityKind, card.listItem, urlDraft],
  );
  const { src: listItemCoverSrc } = useListItemCover(listItemCoverSource);
  const ytCourseInfo = useMemo(
    () =>
      card.entityKind === "list_item" ? parseYouTubeCourseUrl(urlDraft) : null,
    [card.entityKind, urlDraft],
  );

  // Sync display & layout prefs across Quick-Edit modals
  useEffect(() => {
    const onTypoSync = (e: Event) => {
      const detail = (e as CustomEvent<ReaderDisplayPrefs>).detail;
      if (detail) setEditorDisplayPrefs(detail);
    };
    const onLayoutSync = (e: Event) => {
      const detail = (e as CustomEvent<ListsQuickEditLayoutPrefs>).detail;
      if (detail) setLayoutPrefs(detail);
    };
    window.addEventListener(LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT, onTypoSync);
    window.addEventListener(LISTS_QUICK_EDIT_LAYOUT_PREFS_SYNC_EVENT, onLayoutSync);
    return () => {
      window.removeEventListener(LISTS_EDITOR_DISPLAY_PREFS_SYNC_EVENT, onTypoSync);
      window.removeEventListener(LISTS_QUICK_EDIT_LAYOUT_PREFS_SYNC_EVENT, onLayoutSync);
    };
  }, []);

  const editorTypoStyle = useMemo(
    () => buildReaderTypographyStyle(editorDisplayPrefs, "notes"),
    [editorDisplayPrefs],
  );

  const patchEditorTypo = useCallback((partial: Partial<ReaderDisplayPrefs>) => {
    setEditorDisplayPrefs((prev) =>
      saveListsEditorDisplayPrefs({ ...prev, ...partial }),
    );
  }, []);

  const patchLayoutPrefs = useCallback(
    (partial: Partial<ListsQuickEditLayoutPrefs>) => {
      setLayoutPrefs((prev) =>
        saveListsQuickEditLayoutPrefs({ ...prev, ...partial }),
      );
    },
    [],
  );

  // Close Aa popover on outside click
  useEffect(() => {
    if (!typoOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (typoRef.current && !typoRef.current.contains(e.target as Node)) {
        setTypoOpen(false);
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [typoOpen]);

  // Persist pending body immediately
  const persistHtmlBody = useCallback(
    (targetCard: ResolvedSearchCard, html: string) => {
      const normalized = html === "<p></p>" ? "" : html;
      if (targetCard.entityKind === "note" && targetCard.note) {
        const derived = computeEntryDerivedFields(normalized);
        const shouldExt = shouldExternalizeEntryBody(targetCard.note.type, normalized);
        void saveNoteBody(targetCard.note.id, normalized, derived.contentPreview);
        onUpdateEntry(targetCard.note.id, {
          content: shouldExt ? "" : normalized,
          bodyExternalized: shouldExt,
          contentPreview: derived.contentPreview,
          wordCount: derived.wordCount,
        });
      } else if (targetCard.entityKind === "list_item" && targetCard.listItem) {
        const derived = computeListItemDerivedFields(normalized);
        const shouldExt = shouldExternalizeListItemBody(normalized);
        void saveListItemBody(targetCard.listItem.id, normalized, derived.contentPreview);
        onUpdateListItem(targetCard.listItem.id, {
          content: shouldExt ? "" : normalized,
          bodyExternalized: shouldExt,
          contentPreview: derived.contentPreview,
          wordCount: derived.wordCount,
        });
      } else if (targetCard.entityKind === "entry" && targetCard.entry) {
        onUpdateEntry(targetCard.entry.id, { content: normalized });
      } else if (targetCard.entityKind === "contact" && targetCard.contact) {
        const derived = computeContactBioDerivedFields(normalized);
        const shouldExt = shouldExternalizeContactBio(normalized);
        void saveContactBody(targetCard.contact.id, normalized, derived.bioPreview);
        onUpdateContact(targetCard.contact.id, {
          bioHtml: shouldExt ? "" : normalized,
          bodyExternalized: shouldExt,
          bioPreview: derived.bioPreview,
          bioWordCount: derived.bioWordCount,
        });
      }
    },
    [onUpdateEntry, onUpdateListItem, onUpdateContact],
  );

  const flushPendingBody = useCallback(() => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    const currentCard = latestCardRef.current;
    if (pendingHtmlRef.current !== null) {
      const html = pendingHtmlRef.current;
      pendingHtmlRef.current = null;
      persistHtmlBody(currentCard, html);
      setBodyDirty(false);
      setSaveState("saved");
    } else if (
      pendingPlainRef.current !== null &&
      currentCard.entityKind === "habit" &&
      currentCard.habit
    ) {
      const text = pendingPlainRef.current;
      pendingPlainRef.current = null;
      onUpdateHabit(currentCard.habit.id, { purpose: text });
      setBodyDirty(false);
      setSaveState("saved");
    }
  }, [persistHtmlBody, onUpdateHabit]);

  const commitTitle = useCallback(() => {
    const clean = titleDraft.trim();
    const currentCard = latestCardRef.current;
    if (!clean || clean === currentCard.title) return;
    if (currentCard.entityKind === "note" && currentCard.note) {
      onUpdateEntry(currentCard.note.id, { title: clean });
    } else if (currentCard.entityKind === "list_item" && currentCard.listItem) {
      onUpdateListItem(currentCard.listItem.id, { title: clean });
    } else if (currentCard.entityKind === "entry" && currentCard.entry) {
      onUpdateEntry(currentCard.entry.id, { title: clean });
    } else if (currentCard.entityKind === "habit" && currentCard.habit) {
      onUpdateHabit(currentCard.habit.id, { title: clean });
    }
  }, [titleDraft, onUpdateEntry, onUpdateListItem, onUpdateHabit]);

  const flushAll = useCallback(() => {
    commitTitle();
    flushPendingBody();
  }, [commitTitle, flushPendingBody]);

  // Sync scalar drafts & load rich body whenever inspected entity changes
  useEffect(() => {
    setTitleDraft(card.title);
    setUrlDraft(card.listItem?.url || card.url || "");
    setProviderDraft(card.listItem?.provider || "");
    setResourceTypeDraft(card.listItem?.resourceType || "");
    setDueDateDraft(
      card.listItem?.scheduledAt ? card.listItem.scheduledAt.slice(0, 10) : "",
    );
    setTagInput("");
    setBodyDirty(false);
    setSaveState("idle");
    setCoverImgErrorSrc(null);
    setVideoActive(false);
    setCinemaMode(false);
    pendingHtmlRef.current = null;
    pendingPlainRef.current = null;

    let cancelled = false;
    const loadBody = async () => {
      if (card.entityKind === "note" && card.note) {
        setBodyLoading(true);
        try {
          const html = await resolveEntryContent(card.note);
          if (!cancelled) {
            setBodyHtml(html || "");
          }
        } finally {
          if (!cancelled) setBodyLoading(false);
        }
      } else if (card.entityKind === "list_item" && card.listItem) {
        setBodyLoading(true);
        try {
          const html = await resolveListItemContent(card.listItem);
          if (!cancelled) {
            setBodyHtml(html || "");
          }
        } finally {
          if (!cancelled) setBodyLoading(false);
        }
      } else if (card.entityKind === "entry" && card.entry) {
        const raw = card.entry.content || "";
        const html = /<[a-z][\s\S]*>/i.test(raw)
          ? raw
          : raw
            ? plainTextToHtmlParagraphs(raw)
            : "";
        setBodyHtml(html);
        setBodyLoading(false);
      } else if (card.entityKind === "habit" && card.habit) {
        setPlainBodyDraft(card.habit.purpose || "");
        setBodyLoading(false);
      } else if (card.entityKind === "contact" && card.contact) {
        setBodyLoading(true);
        try {
          const html = await resolveContactBio(card.contact);
          if (!cancelled) {
            setBodyHtml(html || "");
          }
        } finally {
          if (!cancelled) setBodyLoading(false);
        }
      } else {
        setBodyHtml("");
        setPlainBodyDraft("");
        setBodyLoading(false);
      }
    };
    void loadBody();

    return () => {
      cancelled = true;
      flushPendingBody();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entityKey]);

  // Stop inline video if URL changes away from YouTube
  useEffect(() => {
    if (!ytCourseInfo && videoActive) {
      setVideoActive(false);
      setCinemaMode(false);
    }
  }, [ytCourseInfo, videoActive]);

  // Auto-size title textarea
  useEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight}px`;
  }, [titleDraft, entityKey]);

  // Escape closes popover first, then modal
  useEffect(() => {
    if (!isModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (typoOpen) {
        e.preventDefault();
        e.stopPropagation();
        setTypoOpen(false);
        return;
      }
      if (onClose) {
        e.preventDefault();
        e.stopPropagation();
        flushAll();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [isModal, typoOpen, onClose, flushAll]);

  const scheduleHtmlSave = useCallback(
    (nextHtml: string) => {
      setBodyHtml(nextHtml);
      setBodyDirty(true);
      setSaveState("saving");
      pendingHtmlRef.current = nextHtml;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      const capturedKey = entityKey;
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        if (latestEntityKeyRef.current !== capturedKey) return;
        const html = pendingHtmlRef.current;
        pendingHtmlRef.current = null;
        if (html !== null) {
          persistHtmlBody(latestCardRef.current, html);
        }
        setBodyDirty(false);
        setSaveState("saved");
      }, 350);
    },
    [entityKey, persistHtmlBody],
  );

  const schedulePlainSave = useCallback(
    (nextPlain: string) => {
      setPlainBodyDraft(nextPlain);
      setBodyDirty(true);
      setSaveState("saving");
      pendingPlainRef.current = nextPlain;
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current);
      }
      const capturedKey = entityKey;
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null;
        if (latestEntityKeyRef.current !== capturedKey) return;
        const text = pendingPlainRef.current;
        pendingPlainRef.current = null;
        const currentCard = latestCardRef.current;
        if (text !== null && currentCard.entityKind === "habit" && currentCard.habit) {
          onUpdateHabit(currentCard.habit.id, { purpose: text });
        }
        setBodyDirty(false);
        setSaveState("saved");
      }, 350);
    },
    [entityKey, onUpdateHabit],
  );

  const sameVibeItems = useMemo(
    () => computeSameVibeItems(card, allCardsPool, 8),
    [card, allCardsPool],
  );

  const isTitleEditable =
    card.entityKind === "note" ||
    card.entityKind === "list_item" ||
    card.entityKind === "entry" ||
    card.entityKind === "habit";

  const isRichBodyEditable =
    card.entityKind === "note" ||
    card.entityKind === "list_item" ||
    card.entityKind === "entry" ||
    card.entityKind === "contact";

  const isPlainBodyEditable = card.entityKind === "habit";

  const canEditTags =
    card.entityKind === "note" ||
    card.entityKind === "list_item" ||
    card.entityKind === "entry" ||
    card.entityKind === "contact";

  const canPin =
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
      onUpdateListItem(card.listItem.id, { favorite: !card.listItem.favorite });
    } else if (card.entityKind === "entry" && card.entry) {
      onUpdateEntry(card.entry.id, { pinned: !card.entry.pinned });
    } else if (card.entityKind === "contact" && card.contact) {
      onUpdateContact(card.contact.id, { favorite: !card.contact.favorite });
    }
  };

  const handleCopyUrl = useCallback(() => {
    const target = normalizeExternalUrl(urlDraft) || urlDraft.trim();
    if (!target) return;
    void navigator.clipboard?.writeText(target).then(() => {
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1600);
    });
  }, [urlDraft]);

  const notebooks = workspace.noteNotebooks || [];
  const flattenedLists = useMemo(
    () => flattenListTree(workspace.lists || []),
    [workspace.lists],
  );
  const validOpenUrl = normalizeExternalUrl(urlDraft);
  const domain = extractDomainLabel(urlDraft || card.url);
  const showListItemBanner = Boolean(
    card.entityKind === "list_item" &&
      listItemCoverSrc &&
      coverImgErrorSrc !== listItemCoverSrc,
  );
  const isPinnedOrFavorite =
    card.entityKind === "list_item"
      ? Boolean(card.listItem?.favorite)
      : card.entityKind === "contact"
        ? Boolean(card.contact?.favorite)
        : card.pinned;

  const handleCloseClick = () => {
    flushAll();
    onClose?.();
  };

  const renderInlineVideoPlayer = (isCinemaSlot: boolean) => {
    if (card.entityKind !== "list_item" || !card.listItem || !ytCourseInfo || !videoActive) {
      return null;
    }
    return (
      <CourseYouTubePlayer
        item={{
          ...card.listItem,
          title: titleDraft.trim() || card.listItem.title,
          provider: providerDraft.trim(),
          url: validOpenUrl || urlDraft,
        }}
        mode="theater"
        autoplay
        maxHeightClass={isCinemaSlot ? "max-h-[52vh]" : "max-h-[380px]"}
        hideHeader
        hideControlsBar
        onClose={() => {
          setVideoActive(false);
          setCinemaMode(false);
        }}
        onOpenStudyTab={() => {
          flushAll();
          onJumpToView(card);
        }}
        onMarkCompleted={() => {
          onUpdateListItem(card.listItem!.id, {
            status: "done",
            completedAt: new Date().toISOString(),
          });
        }}
      />
    );
  };

  const showSourceSection =
    card.entityKind === "list_item" || Boolean(validOpenUrl) || Boolean(card.sourceLabel);

  const editorBody = (
    <div
      className={
        isModal
          ? "relative z-10 w-full h-[100dvh] md:h-[88vh] md:w-[var(--qe-modal-w)] md:max-w-[calc(100vw-3rem)] rounded-none md:rounded-2xl border-0 md:border shadow-2xl flex flex-col overflow-hidden"
          : "flex flex-col h-full min-h-0"
      }
      style={
        isModal
          ? ({
              backgroundColor: "var(--bg-canvas)",
              borderColor: "var(--border-subtle)",
              boxShadow: "var(--shadow-popover)",
              "--qe-modal-w": `${
                cinemaMode && videoActive && ytCourseInfo
                  ? Math.max(1280, layoutPrefs.leftPaneWidth + layoutPrefs.rightPaneWidth)
                  : layoutPrefs.leftPaneWidth + layoutPrefs.rightPaneWidth
              }px`,
              "--qe-right-w": `${layoutPrefs.rightPaneWidth}px`,
            } as React.CSSProperties)
          : ({
              "--qe-right-w": `${layoutPrefs.rightPaneWidth}px`,
            } as React.CSSProperties)
      }
      onClick={(e) => {
        if (isModal) e.stopPropagation();
      }}
    >
      {/* Sticky Top Header */}
      <header
        className="h-12 px-3 sm:px-4 border-b flex items-center justify-between gap-2 shrink-0"
        style={{
          borderColor: "var(--border-subtle)",
          backgroundColor: "var(--bg-surface)",
        }}
      >
        {/* Left: Optional Back button + Type Pill + Date + Save Status */}
        <div className="flex items-center gap-2 min-w-0">
          {canGoBack && onGoBack && (
            <button
              type="button"
              onClick={() => {
                flushAll();
                onGoBack();
              }}
              aria-label="Back to previous item"
              title="Back"
              className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0 cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
              style={{ color: "var(--text-secondary)" }}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div
            className="flex items-center gap-1.5 min-w-0 text-xs font-medium"
            style={{ color: "var(--text-secondary)" }}
          >
            <span
              aria-hidden="true"
              className="w-2 h-2 rounded-full shrink-0"
              style={{ backgroundColor: "var(--accent)" }}
            />
            <span className="truncate max-w-[140px] sm:max-w-[220px]">
              {card.typeLabel}
            </span>
            {card.updatedAtMs > 0 && (
              <span
                className="hidden sm:inline text-[11px]"
                style={{ color: "var(--text-muted)" }}
              >
                · {formatRelativeDate(card.updatedAtMs)}
              </span>
            )}
          </div>
          <span
            className="hidden sm:inline text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded"
            style={{
              color: "var(--text-muted)",
              backgroundColor: "var(--bg-surface-subtle)",
            }}
          >
            {saveState === "saving"
              ? "Saving…"
              : saveState === "saved" && !bodyDirty
                ? "Saved"
                : "Saved"}
          </span>
        </div>

        {/* Right: Cinema toggle (when video active), Aa popover, Pin/Fav, Open Tab, Open in View, Close */}
        <div className="flex items-center gap-1 shrink-0">
          {ytCourseInfo && videoActive && (
            <>
              <button
                type="button"
                onClick={() => setCinemaMode((v) => !v)}
                title={cinemaMode ? "Exit cinema width" : "Expand video to cinema width"}
                aria-pressed={cinemaMode}
                className="hidden md:inline-flex h-8 px-2.5 rounded-lg border text-xs font-medium items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: cinemaMode ? "var(--accent-soft)" : "var(--bg-canvas)",
                  borderColor: cinemaMode ? "var(--accent)" : "var(--border-subtle)",
                  color: cinemaMode ? "var(--accent)" : "var(--text-secondary)",
                }}
              >
                {cinemaMode ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Standard</span>
                  </>
                ) : (
                  <>
                    <RectangleHorizontal className="w-3.5 h-3.5 shrink-0" />
                    <span>Cinema</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setVideoActive(false);
                  setCinemaMode(false);
                }}
                title="Close video and show thumbnail"
                aria-label="Close video and show thumbnail"
                className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{ color: "var(--text-muted)" }}
              >
                <ImageIcon className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          {/* Display & Layout Popover (Aa) */}
          <div className="relative" ref={typoRef}>
            <button
              type="button"
              onClick={() => setTypoOpen((v) => !v)}
              title="Display & layout settings"
              aria-label="Display & layout settings"
              aria-expanded={typoOpen}
              className="h-8 px-2 rounded-lg text-xs font-semibold flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                color: typoOpen ? "var(--text-primary)" : "var(--text-muted)",
                backgroundColor: typoOpen ? "var(--bg-surface-hover)" : undefined,
              }}
            >
              Aa
            </button>

            {typoOpen && (
              <div
                className="absolute right-0 top-full mt-1.5 z-50 w-72 max-h-[80vh] overflow-y-auto rounded-xl border p-3 shadow-xl space-y-3"
                style={{
                  backgroundColor: "var(--bg-elevated)",
                  borderColor: "var(--border-subtle)",
                  boxShadow: "var(--shadow-popover)",
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Display & Layout
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      patchEditorTypo({ ...DEFAULT_LISTS_EDITOR_DISPLAY_PREFS });
                      patchLayoutPrefs({ ...DEFAULT_LISTS_QUICK_EDIT_LAYOUT_PREFS });
                    }}
                    title="Reset typography and pane widths to defaults"
                    className="h-6 px-1.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    style={{ color: "var(--text-muted)" }}
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                </div>

                {/* Font family */}
                <div className="space-y-1">
                  <div
                    className="text-[11px] font-medium"
                    style={{ color: "var(--text-muted)" }}
                  >
                    Font
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        { id: "auto", label: "Auto" },
                        { id: "sans", label: "Sans" },
                        { id: "serif", label: "Serif" },
                        { id: "mono", label: "Mono" },
                      ] as { id: ReaderFontFamily; label: string }[]
                    ).map((opt) => {
                      const active = editorDisplayPrefs.fontFamily === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => patchEditorTypo({ fontFamily: opt.id })}
                          className="h-7 rounded-md border text-[11px] font-medium cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-surface-subtle)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Font size */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: "var(--text-muted)" }}>Size</span>
                    <span
                      className="font-mono tabular-nums font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {editorDisplayPrefs.fontSize}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min={13}
                    max={22}
                    step={1}
                    value={editorDisplayPrefs.fontSize}
                    onChange={(e) =>
                      patchEditorTypo({ fontSize: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                  <div className="grid grid-cols-3 gap-1">
                    {[14, 16, 18].map((px) => {
                      const active = editorDisplayPrefs.fontSize === px;
                      return (
                        <button
                          key={px}
                          type="button"
                          onClick={() => patchEditorTypo({ fontSize: px })}
                          className="h-6 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? "var(--accent-soft)"
                              : "var(--bg-surface-subtle)",
                            borderColor: active
                              ? "var(--accent)"
                              : "var(--border-subtle)",
                            color: active
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                          }}
                        >
                          {px}px
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Line height */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span style={{ color: "var(--text-muted)" }}>Line height</span>
                    <span
                      className="font-mono tabular-nums font-medium"
                      style={{ color: "var(--text-primary)" }}
                    >
                      {editorDisplayPrefs.lineHeight.toFixed(2)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1.35}
                    max={2.1}
                    step={0.05}
                    value={editorDisplayPrefs.lineHeight}
                    onChange={(e) =>
                      patchEditorTypo({ lineHeight: Number(e.target.value) })
                    }
                    className="w-full accent-[var(--accent)] cursor-pointer"
                  />
                </div>

                {/* Pane Widths (desktop side-by-side layout) */}
                <div
                  className="hidden md:block pt-2.5 border-t space-y-2.5"
                  style={{ borderColor: "var(--border-subtle)" }}
                >
                  <div
                    className="text-[11px] font-semibold"
                    style={{ color: "var(--text-primary)" }}
                  >
                    Pane Widths
                  </div>

                  {isModal && (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span style={{ color: "var(--text-muted)" }}>Left pane</span>
                        <span
                          className="font-mono tabular-nums font-medium"
                          style={{ color: "var(--text-primary)" }}
                        >
                          {layoutPrefs.leftPaneWidth}px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={520}
                        max={1100}
                        step={20}
                        value={layoutPrefs.leftPaneWidth}
                        onChange={(e) =>
                          patchLayoutPrefs({ leftPaneWidth: Number(e.target.value) })
                        }
                        className="w-full accent-[var(--accent)] cursor-pointer"
                      />
                      <div className="grid grid-cols-3 gap-1">
                        {[640, 760, 920].map((px) => {
                          const active = layoutPrefs.leftPaneWidth === px;
                          return (
                            <button
                              key={px}
                              type="button"
                              onClick={() => patchLayoutPrefs({ leftPaneWidth: px })}
                              className="h-6 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer"
                              style={{
                                backgroundColor: active
                                  ? "var(--accent-soft)"
                                  : "var(--bg-surface-subtle)",
                                borderColor: active
                                  ? "var(--accent)"
                                  : "var(--border-subtle)",
                                color: active
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                              }}
                            >
                              {px}px
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span style={{ color: "var(--text-muted)" }}>Right pane</span>
                      <span
                        className="font-mono tabular-nums font-medium"
                        style={{ color: "var(--text-primary)" }}
                      >
                        {layoutPrefs.rightPaneWidth}px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={280}
                      max={520}
                      step={10}
                      value={layoutPrefs.rightPaneWidth}
                      onChange={(e) =>
                        patchLayoutPrefs({ rightPaneWidth: Number(e.target.value) })
                      }
                      className="w-full accent-[var(--accent)] cursor-pointer"
                    />
                    <div className="grid grid-cols-3 gap-1">
                      {[300, 360, 440].map((px) => {
                        const active = layoutPrefs.rightPaneWidth === px;
                        return (
                          <button
                            key={px}
                            type="button"
                            onClick={() => patchLayoutPrefs({ rightPaneWidth: px })}
                            className="h-6 rounded-md border text-[11px] font-mono tabular-nums cursor-pointer"
                            style={{
                              backgroundColor: active
                                ? "var(--accent-soft)"
                                : "var(--bg-surface-subtle)",
                              borderColor: active
                                ? "var(--accent)"
                                : "var(--border-subtle)",
                              color: active
                                ? "var(--accent)"
                                : "var(--text-secondary)",
                            }}
                          >
                            {px}px
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <p
                  className="text-[10px] leading-snug pt-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  Syncs with Quick-Edit modal display and pane width preferences.
                </p>
              </div>
            )}
          </div>

          {canPin && (
            <button
              type="button"
              onClick={handleTogglePin}
              aria-label={isPinnedOrFavorite ? "Unpin" : "Pin"}
              title={
                card.entityKind === "contact" || card.entityKind === "list_item"
                  ? isPinnedOrFavorite
                    ? "Remove favorite"
                    : "Favorite"
                  : isPinnedOrFavorite
                    ? "Unpin"
                    : "Pin"
              }
              className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{
                color: isPinnedOrFavorite
                  ? card.entityKind === "contact" || card.entityKind === "list_item"
                    ? "#f59e0b"
                    : "var(--accent)"
                  : "var(--text-muted)",
              }}
            >
              {card.entityKind === "contact" || card.entityKind === "list_item" ? (
                <Star className={`w-4 h-4 ${isPinnedOrFavorite ? "fill-current" : ""}`} />
              ) : (
                <Pin className="w-3.5 h-3.5" />
              )}
            </button>
          )}

          {isModal && onOpenInTab && (
            <button
              type="button"
              onClick={() => {
                flushAll();
                onOpenInTab(card);
              }}
              aria-label="Open in tab"
              title="Open in new tab"
              className="h-8 px-2 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-secondary)" }}
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tab</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              flushAll();
              onJumpToView(card);
            }}
            aria-label={`Open in ${card.viewLabel}`}
            title={`Open in ${card.viewLabel}`}
            className="h-8 px-2.5 rounded-lg text-xs font-medium inline-flex items-center gap-1 cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: "var(--accent)",
              color: "var(--accent-fg, #ffffff)",
            }}
          >
            <span className="hidden sm:inline">{card.viewLabel}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </button>

          {isModal && onClose && (
            <button
              type="button"
              onClick={handleCloseClick}
              aria-label="Close modal"
              title="Close (Esc)"
              className="h-8 w-8 rounded-lg flex items-center justify-center transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
              style={{ color: "var(--text-muted)" }}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Cinema Wide Video Slot (for YouTube list items) */}
      {ytCourseInfo && videoActive && cinemaMode && (
        <div
          className="shrink-0 px-3 sm:px-5 py-3 border-b"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {renderInlineVideoPlayer(true)}
        </div>
      )}

      {/* Body: Two columns on desktop (md+), single scrollable stack on mobile */}
      <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
        {/* LEFT COLUMN: Cover / Video + Title + Quote / Task Toggle + Rich Editor */}
        <div className="flex-1 min-w-0 md:overflow-y-auto overscroll-none px-4 sm:px-6 py-5 space-y-5">
          {/* List Item Inline YouTube Player OR Cover Banner */}
          {ytCourseInfo && videoActive && !cinemaMode ? (
            renderInlineVideoPlayer(false)
          ) : !videoActive && showListItemBanner ? (
            <div
              className="group relative aspect-video w-full max-h-[260px] rounded-xl overflow-hidden border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <img
                src={listItemCoverSrc!}
                alt={titleDraft.trim() || card.title}
                referrerPolicy="no-referrer"
                onError={() => setCoverImgErrorSrc(listItemCoverSrc!)}
                className="w-full h-full object-cover"
              />
              {ytCourseInfo && (
                <button
                  type="button"
                  onClick={() => setVideoActive(true)}
                  className="absolute bottom-3 left-3 h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-lg cursor-pointer transition-opacity hover:opacity-95"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg, #ffffff)",
                  }}
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Play Video</span>
                </button>
              )}
            </div>
          ) : !videoActive && ytCourseInfo ? (
            <div
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border"
              style={{
                backgroundColor: "var(--bg-surface-subtle)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-center gap-2 min-w-0">
                <Play className="w-4 h-4 shrink-0" style={{ color: "var(--accent)" }} />
                <span className="text-xs font-medium truncate">YouTube Video / Course</span>
              </div>
              <button
                type="button"
                onClick={() => setVideoActive(true)}
                className="h-7 px-2.5 rounded-lg text-[11px] font-semibold shrink-0 cursor-pointer"
                style={{
                  backgroundColor: "var(--accent)",
                  color: "var(--accent-fg, #ffffff)",
                }}
              >
                Play
              </button>
            </div>
          ) : null}

          {/* Book Cover Preview for Book / Highlight */}
          {(card.entityKind === "book" || card.entityKind === "highlight") &&
            resolvedBookCover && (
              <div
                className="w-28 aspect-[3/4] rounded-lg overflow-hidden border"
                style={{ borderColor: "var(--border-subtle)" }}
              >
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
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-xs font-medium cursor-pointer transition-colors"
              style={{
                borderColor: card.completed ? "var(--accent)" : "var(--border-subtle)",
                backgroundColor: card.completed ? "var(--accent-soft)" : "var(--bg-surface)",
                color: card.completed ? "var(--accent)" : "var(--text-primary)",
              }}
            >
              <Check className="w-3.5 h-3.5" />
              <span>{card.completed ? "Completed" : "Mark complete"}</span>
            </button>
          )}

          {/* Title */}
          {isTitleEditable ? (
            <textarea
              ref={titleRef}
              rows={1}
              value={titleDraft}
              onChange={(e) => setTitleDraft(e.target.value)}
              onBlur={commitTitle}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.metaKey && !e.ctrlKey) {
                  e.preventDefault();
                  e.currentTarget.blur();
                  editorRef.current?.commands.focus("start");
                }
              }}
              placeholder="Untitled"
              className="w-full bg-transparent font-display text-lg font-bold tracking-tight leading-snug resize-none outline-none overflow-hidden placeholder:opacity-40"
              style={{ color: "var(--text-primary)" }}
            />
          ) : (
            <h2
              className="font-display text-lg font-bold tracking-tight leading-snug"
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

          {/* Rich Body Editor (or plain textarea for habits / excerpt for read-only types) */}
          {isRichBodyEditable ? (
            <div
              className="border-t pt-4 kanso-ai-reader-surface"
              style={{
                borderColor: "var(--border-subtle)",
                ...editorTypoStyle,
              }}
              data-reader-font={editorDisplayPrefs.fontFamily}
            >
              {bodyLoading ? (
                <div
                  className="h-44 rounded-xl border animate-pulse"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                />
              ) : (
                <TiptapEditor
                  key={entityKey}
                  docId={entityKey}
                  content={bodyHtml}
                  onChange={scheduleHtmlSave}
                  onBlur={(ed) => {
                    const html = ed.getHTML();
                    const normalized = html === "<p></p>" ? "" : html;
                    if (normalized !== bodyHtml || pendingHtmlRef.current !== null) {
                      pendingHtmlRef.current = normalized;
                      flushPendingBody();
                    }
                  }}
                  variant="borderless"
                  placeholder={
                    card.entityKind === "contact"
                      ? "Write bio, context, or meeting notes..."
                      : "Write notes, links, or type / for blocks..."
                  }
                  minHeight={220}
                  onEditorReady={(ed) => {
                    editorRef.current = ed;
                  }}
                />
              )}
            </div>
          ) : isPlainBodyEditable ? (
            <div
              className="border-t pt-4 space-y-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <span
                className="text-[11px] font-medium"
                style={{ color: "var(--text-muted)" }}
              >
                Purpose
              </span>
              <textarea
                value={plainBodyDraft}
                onChange={(e) => schedulePlainSave(e.target.value)}
                rows={8}
                placeholder="Why does this habit matter?"
                className="w-full p-3 rounded-xl border text-sm leading-relaxed resize-y focus:outline-none focus:border-[var(--accent)]"
                style={{
                  backgroundColor: "var(--bg-surface)",
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-primary)",
                }}
              />
            </div>
          ) : (
            card.excerpt && (
              <div
                className="border-t pt-4 text-sm leading-relaxed whitespace-pre-wrap kanso-ai-reader-surface"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                  ...editorTypoStyle,
                }}
                data-reader-font={editorDisplayPrefs.fontFamily}
              >
                {card.excerpt}
              </div>
            )
          )}
        </div>

        {/* RIGHT COLUMN: Cohesive Grouped Metadata & Same Vibe Pane */}
        <aside
          className="w-full md:w-[var(--qe-right-w)] shrink-0 border-t md:border-t-0 md:border-l md:overflow-y-auto overscroll-none flex flex-col divide-y"
          style={{
            borderColor: "var(--border-subtle)",
            backgroundColor: "var(--bg-surface)",
          }}
        >
          {/* GROUP 1: PROPERTIES */}
          <section className="px-5 py-4 space-y-1" style={{ borderColor: "var(--border-subtle)" }}>
            <PaneSectionLabel>Properties</PaneSectionLabel>

            {card.entityKind === "note" && card.note && (
              <>
                <RailRow icon={<ListChecks className="w-3.5 h-3.5" />} label="Status">
                  <div className="relative inline-flex items-center max-w-full">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full pointer-events-none absolute left-2.5 shrink-0"
                      style={{
                        backgroundColor:
                          NOTE_STATUS_OPTIONS.find(
                            (o) => o.value === (card.note?.noteStatus || "active"),
                          )?.color || "var(--text-muted)",
                      }}
                    />
                    <select
                      value={card.note.noteStatus || "active"}
                      onChange={(e) =>
                        onUpdateEntry(card.note!.id, {
                          noteStatus: e.target.value as NoteStatus,
                        })
                      }
                      className="h-7 pl-6 pr-6 rounded-full border text-[11.5px] font-medium outline-none cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] appearance-none max-w-full truncate"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {NOTE_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="w-3 h-3 pointer-events-none absolute right-2 opacity-50"
                    />
                  </div>
                </RailRow>

                <RailRow icon={<BookOpen className="w-3.5 h-3.5" />} label="Notebook">
                  <div className="relative inline-flex items-center max-w-full">
                    <select
                      value={card.note.notebookId || ""}
                      onChange={(e) =>
                        onUpdateEntry(card.note!.id, {
                          notebookId: e.target.value || null,
                        })
                      }
                      className="h-7 pl-2.5 pr-6 rounded-full border text-[11.5px] font-medium outline-none cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] appearance-none max-w-[210px] truncate"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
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
                    <ChevronDown
                      aria-hidden="true"
                      className="w-3 h-3 pointer-events-none absolute right-2 opacity-50"
                    />
                  </div>
                </RailRow>
              </>
            )}

            {card.entityKind === "list_item" && card.listItem && (
              <>
                <RailRow icon={<ListChecks className="w-3.5 h-3.5" />} label="Status">
                  <div className="relative inline-flex items-center max-w-full">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full pointer-events-none absolute left-2.5 shrink-0"
                      style={{
                        backgroundColor:
                          LIST_STATUS_OPTIONS.find((o) => o.value === card.listItem?.status)
                            ?.color || "var(--text-muted)",
                      }}
                    />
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
                      className="h-7 pl-6 pr-6 rounded-full border text-[11.5px] font-medium outline-none cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] appearance-none max-w-full truncate"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {LIST_STATUS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="w-3 h-3 pointer-events-none absolute right-2 opacity-50"
                    />
                  </div>
                </RailRow>

                <RailRow icon={<FolderKanban className="w-3.5 h-3.5" />} label="List">
                  <div className="relative inline-flex items-center max-w-full">
                    <select
                      value={card.listItem.listId}
                      onChange={(e) =>
                        onUpdateListItem(card.listItem!.id, {
                          listId: e.target.value,
                        })
                      }
                      className="h-7 pl-2.5 pr-6 rounded-full border text-[11.5px] font-medium outline-none cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] appearance-none max-w-[210px] truncate"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {flattenedLists.map((node) => (
                        <option key={node.list.id} value={node.list.id}>
                          {formatIndentedListOptionLabel(node)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="w-3 h-3 pointer-events-none absolute right-2 opacity-50"
                    />
                  </div>
                </RailRow>

                <RailRow icon={<Calendar className="w-3.5 h-3.5" />} label="Due Date">
                  <KansoDatePopover
                    value={dueDateDraft}
                    onChange={(nextDate) => {
                      setDueDateDraft(nextDate);
                      onUpdateListItem(card.listItem!.id, {
                        scheduledAt: nextDate
                          ? new Date(`${nextDate}T12:00:00`).toISOString()
                          : null,
                      });
                    }}
                    placeholder="No date"
                  />
                </RailRow>

                <RailRow icon={<Flag className="w-3.5 h-3.5" />} label="Priority">
                  <div className="relative inline-flex items-center max-w-full">
                    <span
                      aria-hidden="true"
                      className="w-2 h-2 rounded-full pointer-events-none absolute left-2.5 shrink-0"
                      style={{
                        backgroundColor:
                          PRIORITY_OPTIONS.find(
                            (o) => o.id === (card.listItem?.priority ?? "none"),
                          )?.color || "var(--text-muted)",
                      }}
                    />
                    <select
                      value={card.listItem.priority ?? "none"}
                      onChange={(e) =>
                        onUpdateListItem(card.listItem!.id, {
                          priority:
                            e.target.value === "none"
                              ? null
                              : (e.target.value as ListItemPriority),
                        })
                      }
                      className="h-7 pl-6 pr-6 rounded-full border text-[11.5px] font-medium outline-none cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)] appearance-none"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      {PRIORITY_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="w-3 h-3 pointer-events-none absolute right-2 opacity-50"
                    />
                  </div>
                </RailRow>

                <RailRow icon={<Star className="w-3.5 h-3.5" />} label="Rating">
                  <div
                    className="inline-flex items-center gap-0.5 rounded-full px-1 py-0.5"
                    style={{ backgroundColor: "var(--bg-canvas)" }}
                  >
                    {[1, 2, 3, 4, 5].map((star) => {
                      const filled = (card.listItem?.rating ?? 0) >= star;
                      return (
                        <button
                          key={star}
                          type="button"
                          onClick={() =>
                            onUpdateListItem(card.listItem!.id, {
                              rating: card.listItem?.rating === star ? null : star,
                            })
                          }
                          title={
                            card.listItem?.rating === star
                              ? "Clear rating"
                              : `Rate ${star} of 5`
                          }
                          aria-label={`Rate ${star} of 5`}
                          className="h-6 w-6 rounded-full flex items-center justify-center hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                          style={{ color: filled ? "#fbbf24" : "var(--text-muted)" }}
                        >
                          <Star className={`w-3.5 h-3.5 ${filled ? "fill-current" : ""}`} />
                        </button>
                      );
                    })}
                  </div>
                </RailRow>
              </>
            )}

            {/* Generic summary properties for other entity types */}
            {card.entityKind !== "note" && card.entityKind !== "list_item" && (
              <>
                <RailRow icon={<Layers className="w-3.5 h-3.5" />} label="Type">
                  <span
                    className="inline-flex items-center h-6 px-2.5 rounded-full border text-[11px] font-medium"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                      color: "var(--text-primary)",
                    }}
                  >
                    {card.typeLabel}
                  </span>
                </RailRow>

                {card.statusLabel && (
                  <RailRow icon={<ListChecks className="w-3.5 h-3.5" />} label="Status">
                    <span
                      className="inline-flex items-center gap-1.5 h-6 px-2.5 rounded-full border text-[11px] font-medium"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="w-1.5 h-1.5 rounded-full"
                        style={{
                          backgroundColor: card.completed
                            ? "var(--success)"
                            : "var(--accent)",
                        }}
                      />
                      <span>{card.statusLabel}</span>
                    </span>
                  </RailRow>
                )}

                {card.book && (
                  <RailRow icon={<BookOpen className="w-3.5 h-3.5" />} label="Progress">
                    <div className="flex items-center gap-2">
                      <div
                        className="flex-1 h-1.5 rounded-full overflow-hidden"
                        style={{ backgroundColor: "var(--bg-surface-subtle)" }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${Math.min(100, Math.max(0, card.book.progress ?? 0))}%`,
                            backgroundColor: "var(--accent)",
                          }}
                        />
                      </div>
                      <span
                        className="text-[11px] font-mono tabular-nums"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {Math.round(card.book.progress ?? 0)}%
                      </span>
                    </div>
                  </RailRow>
                )}

                {card.wordCount !== undefined && card.wordCount > 0 && (
                  <RailRow icon={<Bookmark className="w-3.5 h-3.5" />} label="Words">
                    <span
                      className="text-xs font-mono tabular-nums"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {card.wordCount.toLocaleString()}
                    </span>
                  </RailRow>
                )}
              </>
            )}
          </section>

          {/* GROUP 2: SOURCE & LINK */}
          {showSourceSection && (
            <section
              className="px-5 py-4 space-y-1"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <PaneSectionLabel>Source & Link</PaneSectionLabel>

              {(card.entityKind === "list_item" || validOpenUrl) && (
                <RailRow icon={<Link2 className="w-3.5 h-3.5" />} label="URL">
                  <div
                    className="flex items-center h-8 pl-2.5 pr-1 rounded-lg border focus-within:border-[var(--accent)] transition-colors"
                    style={{
                      backgroundColor: "var(--bg-canvas)",
                      borderColor: "var(--border-subtle)",
                    }}
                  >
                    {card.entityKind === "list_item" && card.listItem ? (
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
                        className="flex-1 min-w-0 bg-transparent text-xs outline-none placeholder:opacity-50"
                        style={{ color: "var(--text-primary)" }}
                      />
                    ) : (
                      <span
                        className="flex-1 min-w-0 text-xs truncate"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        {domain || urlDraft}
                      </span>
                    )}
                    <div className="flex items-center gap-0.5 shrink-0 pl-1">
                      <button
                        type="button"
                        disabled={!urlDraft.trim()}
                        onClick={handleCopyUrl}
                        title={copiedUrl ? "Copied!" : "Copy URL"}
                        aria-label="Copy URL"
                        className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                        style={{
                          color: copiedUrl ? "var(--success)" : "var(--text-muted)",
                        }}
                      >
                        {copiedUrl ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={!validOpenUrl}
                        onClick={() => validOpenUrl && openExternalUrlSafely(urlDraft)}
                        title="Open link"
                        aria-label="Open link"
                        className="h-6 w-6 rounded-md flex items-center justify-center hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer"
                        style={{
                          color: validOpenUrl ? "var(--accent)" : "var(--text-muted)",
                        }}
                      >
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </RailRow>
              )}

              {card.entityKind === "list_item" && card.listItem ? (
                <>
                  <RailRow icon={<UserRound className="w-3.5 h-3.5" />} label="Source">
                    <input
                      type="text"
                      value={providerDraft}
                      onChange={(e) => setProviderDraft(e.target.value)}
                      onBlur={() =>
                        onUpdateListItem(card.listItem!.id, {
                          provider: providerDraft.trim() || undefined,
                        })
                      }
                      placeholder="e.g. YouTube, MDN"
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)] transition-colors"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                  </RailRow>

                  <RailRow icon={<Bookmark className="w-3.5 h-3.5" />} label="Format">
                    <input
                      type="text"
                      list="kanso-search-peek-resource-types"
                      value={resourceTypeDraft}
                      onChange={(e) => setResourceTypeDraft(e.target.value)}
                      onBlur={() =>
                        onUpdateListItem(card.listItem!.id, {
                          resourceType: resourceTypeDraft.trim() || undefined,
                        })
                      }
                      placeholder="Article, Tool, Video..."
                      className="w-full h-8 px-2.5 rounded-lg border text-xs outline-none focus:border-[var(--accent)] transition-colors"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                        color: "var(--text-primary)",
                      }}
                    />
                    <datalist id="kanso-search-peek-resource-types">
                      {RESOURCE_TYPE_SUGGESTIONS.map((s) => (
                        <option key={s} value={s} />
                      ))}
                    </datalist>
                  </RailRow>
                </>
              ) : (
                card.sourceLabel && (
                  <RailRow icon={<UserRound className="w-3.5 h-3.5" />} label="Source">
                    <span
                      className="text-xs truncate block"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {card.sourceLabel}
                    </span>
                  </RailRow>
                )
              )}
            </section>
          )}

          {/* GROUP 3: ORGANIZATION (Tags) */}
          {(canEditTags || card.tags.length > 0) && (
            <section
              className="px-5 py-4 space-y-1.5"
              style={{ borderColor: "var(--border-subtle)" }}
            >
              <PaneSectionLabel>Organization</PaneSectionLabel>
              <RailRow icon={<Hash className="w-3.5 h-3.5" />} label="Tags" alignTop>
                <div className="flex flex-wrap items-center gap-1.5">
                  {card.tags.map((tag) =>
                    canEditTags ? (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => removeTag(tag)}
                        title={`Remove #${tag}`}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium cursor-pointer transition-colors hover:bg-[var(--bg-surface-hover)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        <span>#{tag}</span>
                        <X className="w-2.5 h-2.5 opacity-60" />
                      </button>
                    ) : (
                      <span
                        key={tag}
                        className="inline-flex items-center px-2 py-0.5 rounded-full border text-[11px] font-medium"
                        style={{
                          borderColor: "var(--border-subtle)",
                          backgroundColor: "var(--bg-canvas)",
                          color: "var(--text-secondary)",
                        }}
                      >
                        #{tag}
                      </span>
                    ),
                  )}
                  {canEditTags && (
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
                        className="w-24 h-6 px-2 rounded-full border text-[11px] bg-transparent focus:outline-none focus:border-[var(--accent)]"
                        style={{
                          borderColor: "var(--border-subtle)",
                          color: "var(--text-primary)",
                        }}
                      />
                      {tagInput.trim() && (
                        <button
                          type="submit"
                          aria-label="Add tag"
                          className="ml-1 h-6 w-6 rounded-full border flex items-center justify-center cursor-pointer hover:bg-[var(--bg-surface-hover)]"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      )}
                    </form>
                  )}
                </div>
              </RailRow>
            </section>
          )}

          {/* GROUP 4: CONNECTIONS (Same Vibe) */}
          <section
            className="px-5 py-4 space-y-2.5"
            style={{ borderColor: "var(--border-subtle)" }}
          >
            <PaneSectionLabel>Connections</PaneSectionLabel>

            <button
              type="button"
              onClick={() => setSameVibeExpanded((v) => !v)}
              className="w-full flex items-center justify-between gap-2 text-xs font-medium cursor-pointer py-0.5 hover:opacity-90"
              style={{ color: "var(--text-secondary)" }}
            >
              <span className="inline-flex items-center gap-1.5">
                <ChevronDown
                  className={`w-3.5 h-3.5 transition-transform ${
                    sameVibeExpanded ? "" : "-rotate-90"
                  }`}
                />
                <span>Same Vibe</span>
              </span>
              <span
                className="text-[10px] font-mono tabular-nums px-1.5 py-0.5 rounded-full"
                style={{
                  backgroundColor: "var(--bg-canvas)",
                  color: "var(--text-muted)",
                }}
              >
                {sameVibeItems.length}
              </span>
            </button>

            {sameVibeExpanded &&
              (sameVibeItems.length === 0 ? (
                <p
                  className="text-[11px] italic py-0.5"
                  style={{ color: "var(--text-muted)" }}
                >
                  Add shared tags or links to surface related items here.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {sameVibeItems.map((match) => (
                    <div
                      key={`${match.card.entityKind}:${match.card.entityId}`}
                      className="group flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg transition-colors hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      style={{ backgroundColor: "var(--bg-canvas)" }}
                      onClick={() => {
                        flushAll();
                        onSelectRelated(match.card);
                      }}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          flushAll();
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
                          className="text-[10.5px] truncate"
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
                            flushAll();
                            onOpenInTab(match.card);
                          }}
                          title="Open in new tab"
                          aria-label={`Open ${match.card.title} in new tab`}
                          className="w-6 h-6 rounded-md flex items-center justify-center opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer shrink-0 hover:bg-[var(--bg-surface-subtle)]"
                          style={{ color: "var(--text-secondary)" }}
                        >
                          <PanelTop className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              ))}
          </section>
        </aside>
      </div>
    </div>
  );

  if (isModal) {
    return createPortal(
      <div
        className="fixed inset-0 z-[120] flex items-stretch md:items-center justify-center md:p-6"
        role="dialog"
        aria-modal="true"
        aria-label={titleDraft.trim() || card.title || "Item details"}
      >
        <div
          className="fixed inset-0 bg-black/50"
          onClick={handleCloseClick}
          aria-hidden="true"
        />
        {editorBody}
      </div>,
      document.body,
    );
  }

  return editorBody;
};
