import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import {
  ArrowDown,
  ArrowUp,
  BookMarked,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  GripVertical,
  Highlighter,
  Link2,
  ListTree,
  Maximize2,
  Merge,
  Minimize2,
  MoreHorizontal,
  Network,
  PanelLeftOpen,
  PanelRight,
  Pencil,
  Plus,
  Scissors,
  Send,
  Sparkles,
  Star,
  StickyNote,
  Trash2,
  Type,
  Undo2,
  Upload,
  X,
} from "lucide-react";
import { aiVaultDb, AI_VAULT_BODY_CHANGE_EVENT } from "../../lib/db";
import { emitSyncBodyDirty } from "../../lib/bodyStore";
import {
  buildNoteHtmlFromAiTurns,
  buildSearchFieldsForChat,
  exportAiChatToMarkdown,
  markdownToRichHtml,
  parseConversationTranscript,
  richHtmlToMarkdown,
  stripHtmlToPlainText,
} from "../../lib/aiVaultParser";
import type {
  AiChatBodyRecord,
  AiChatFolder,
  AiChatRecord,
  AiConversationTurn,
  AiMarginAnnotation,
  AiMarginAnnotationColor,
  AiPlatform,
  AiTurnRole,
} from "../../types/aiVault";
import type { BookNoteLink, BookRecord, Entry } from "../../types";
import { TiptapEditor, TiptapThumbToolbar } from "../TiptapEditor";
import { AiTurnRenderer } from "./AiTurnRenderer";
import { DesktopAiVaultOutline, type AiOutlineItem, type AiOutlineMode } from "./AiVaultOutline";
import { AiVaultInspector, type AiInspectorTab } from "./AiVaultInspector";
import type { AiConnectionMode } from "./AiVaultConnectionsPanel";
import {
  AI_PLATFORM_LIST,
  AI_PLATFORM_META,
  formatAiChatDate,
  getAiFolderBreadcrumb,
  removeAnnotationMarkFromHtml,
  updateAnnotationColorInHtml,
  wrapQuoteInHtmlWithMark,
} from "./aiVaultUiUtils";

export type AiReaderWidth = "normal" | "wide";
export type AiReaderFont = "sans" | "serif" | "mono";

interface AiVaultReaderProps {
  chat: AiChatRecord;
  folders: AiChatFolder[];
  allNotes: Entry[];
  allBooks: BookRecord[];
  sidebarCollapsedDesktop: boolean;
  inspectorOpenDesktop: boolean;
  inspectorTab: AiInspectorTab;
  connMode: AiConnectionMode;
  outlineMode: AiOutlineMode;
  readerWidth: AiReaderWidth;
  readerFont: AiReaderFont;
  onExpandDesktopSidebar: () => void;
  onToggleInspectorDesktop: () => void;
  onInspectorTabChange: (tab: AiInspectorTab) => void;
  onConnModeChange: (mode: AiConnectionMode) => void;
  onToggleOutlineMode: () => void;
  onReaderWidthChange: (width: AiReaderWidth) => void;
  onReaderFontChange: (font: AiReaderFont) => void;
  onUpdateChatMeta: (
    chatId: string,
    patch: Partial<Omit<AiChatRecord, "id" | "createdAt">>,
  ) => void;
  onToggleNoteLink: (noteId: string) => void;
  onToggleBookLink: (bookId: string) => void;
  onSendToNote: (
    chat: AiChatRecord,
    turnsToExport: AiConversationTurn[],
    customTitle?: string,
    customHtml?: string,
  ) => void;
  onDeleteChat: (chat: AiChatRecord) => void;
  onRequestRepopulate: (chat: AiChatRecord) => void;
  onRequestAppendModal: (chat: AiChatRecord) => void;
  onJumpToNote?: (noteId: string) => void;
  onJumpToBookLocation?: (bookLink: BookNoteLink) => void;
  onNotify: (message: string, tone?: "success" | "error" | "neutral") => void;
}

function makeTurnId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return `turn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function extractHeadingsFromTurnHtml(
  html: string,
): Array<{ level: number; text: string }> {
  if (!html || typeof DOMParser === "undefined") return [];
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");
    const list: Array<{ level: number; text: string }> = [];
    doc.body.querySelectorAll("h1, h2, h3").forEach((el) => {
      const level = Number(el.tagName.slice(1)) || 2;
      const text = (el.textContent || "").trim();
      if (text) list.push({ level, text });
    });
    return list;
  } catch {
    return [];
  }
}

function getSplitBlocks(html: string): string[] {
  if (!html || typeof DOMParser === "undefined") return [];
  const doc = new DOMParser().parseFromString(html, "text/html");
  const blocks = Array.from(doc.body.children).map((el) => el.outerHTML);
  if (blocks.length > 1) return blocks;
  const text = stripHtmlToPlainText(html);
  const lines = text.split(/\n+/).filter(Boolean);
  return lines.map((l) => `<p>${l}</p>`);
}

function isLongPromptTurn(turn: AiConversationTurn): boolean {
  if (turn.role !== "user") return false;
  const plain = stripHtmlToPlainText(turn.contentHtml);
  if (plain.length > 420) return true;
  const breakCount = (turn.contentHtml.match(/<\/(p|li|br|pre|h\d)>/gi) || []).length;
  return breakCount > 6;
}

export const AiVaultReader: React.FC<AiVaultReaderProps> = ({
  chat,
  folders,
  allNotes,
  allBooks,
  sidebarCollapsedDesktop,
  inspectorOpenDesktop,
  inspectorTab,
  connMode,
  outlineMode,
  readerWidth,
  readerFont,
  onExpandDesktopSidebar,
  onToggleInspectorDesktop,
  onInspectorTabChange,
  onConnModeChange,
  onToggleOutlineMode,
  onReaderWidthChange,
  onReaderFontChange,
  onUpdateChatMeta,
  onToggleNoteLink,
  onToggleBookLink,
  onSendToNote,
  onDeleteChat,
  onRequestRepopulate,
  onRequestAppendModal,
  onJumpToNote,
  onJumpToBookLocation,
  onNotify,
}) => {
  const [body, setBody] = useState<AiChatBodyRecord | null>(null);
  const [bodyLoaded, setBodyLoaded] = useState(false);

  const [editingTurnId, setEditingTurnId] = useState<string | null>(null);
  const [focusedTurnId, setFocusedTurnId] = useState<string | null>(null);
  const [activeEditor, setActiveEditor] = useState<Editor | null>(null);

  // Header & inline property popovers
  const [displayPopoverOpen, setDisplayPopoverOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);
  const [openRoleMenuTurnId, setOpenRoleMenuTurnId] = useState<string | null>(null);
  const [openMoreTurnId, setOpenMoreTurnId] = useState<string | null>(null);
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);

  // Inline property strip editors
  const [editingProp, setEditingProp] = useState<
    "platform" | "topic" | "sourceUrl" | null
  >(null);
  const [tagDraft, setTagDraft] = useState("");
  const [addingTag, setAddingTag] = useState(false);

  // Quick-Start Paste inside Empty/Draft Thread
  const [quickPasteText, setQuickPasteText] = useState("");

  // Bottom Quick-Append Composer
  const [composerRole, setComposerRole] = useState<AiTurnRole>("user");
  const [composerText, setComposerText] = useState("");

  // Visual Split Mode
  const [splitTargetTurnId, setSplitTargetTurnId] = useState<string | null>(null);

  // Expanded long prompts + thinking + sources
  const [expandedPromptIds, setExpandedPromptIds] = useState<Record<string, boolean>>({});
  const [expandedThinkingIds, setExpandedThinkingIds] = useState<Record<string, boolean>>({});
  const [expandedSourcesIds, setExpandedSourcesIds] = useState<Record<string, boolean>>({});

  const [activeAnnotationId, setActiveAnnotationId] = useState<string | null>(null);
  const [deletedTurnUndo, setDeletedTurnUndo] = useState<{
    turn: AiConversationTurn;
    index: number;
    annotations: AiMarginAnnotation[];
  } | null>(null);
  const [draggingTurnId, setDraggingTurnId] = useState<string | null>(null);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const toolbarContainerRef = useRef<HTMLDivElement | null>(null);
  const [activeOutlineId, setActiveOutlineId] = useState<string | null>(null);
  const [isScrolledDown, setIsScrolledDown] = useState(false);

  const loadBody = useCallback(async () => {
    const rec = await aiVaultDb.getBody(chat.id);
    setBody(rec);
    setBodyLoaded(true);
  }, [chat.id]);

  useEffect(() => {
    setBodyLoaded(false);
    setEditingTurnId(null);
    setFocusedTurnId(null);
    setActiveEditor(null);
    setDeletedTurnUndo(null);
    setSplitTargetTurnId(null);
    setQuickPasteText("");
    setComposerText("");
    void loadBody();
  }, [chat.id, loadBody]);

  useEffect(() => {
    const handleBodyChanged = (e: Event) => {
      const detail = (e as CustomEvent<{ chatId?: string }>).detail;
      if (!detail?.chatId || detail.chatId === chat.id) {
        void loadBody();
      }
    };
    window.addEventListener(AI_VAULT_BODY_CHANGE_EVENT, handleBodyChanged);
    return () =>
      window.removeEventListener(AI_VAULT_BODY_CHANGE_EVENT, handleBodyChanged);
  }, [chat.id, loadBody]);

  // Dismiss popovers on outside click
  useEffect(() => {
    if (
      !displayPopoverOpen &&
      !moreMenuOpen &&
      !openRoleMenuTurnId &&
      !openMoreTurnId &&
      !editingProp
    ) {
      return;
    }
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest("[data-ai-popover-root]")) return;
      setDisplayPopoverOpen(false);
      setMoreMenuOpen(false);
      setOpenRoleMenuTurnId(null);
      setOpenMoreTurnId(null);
      setEditingProp(null);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [
    displayPopoverOpen,
    moreMenuOpen,
    openRoleMenuTurnId,
    openMoreTurnId,
    editingProp,
  ]);

  const persistBody = useCallback(
    (
      nextTurns: AiConversationTurn[],
      nextAnnotations: AiMarginAnnotation[],
      syncMeta = true,
    ) => {
      const searchFields = buildSearchFieldsForChat(nextTurns, nextAnnotations);
      const nextBody: AiChatBodyRecord = {
        chatId: chat.id,
        turns: nextTurns,
        annotations: nextAnnotations,
        searchText: searchFields.searchText,
        searchPromptText: searchFields.searchPromptText,
        searchReplyText: searchFields.searchReplyText,
        updatedAt: new Date().toISOString(),
      };
      setBody(nextBody);
      void aiVaultDb.saveBody(nextBody);
      emitSyncBodyDirty("ai", chat.id);
      if (syncMeta) {
        onUpdateChatMeta(chat.id, {
          turnCount: nextTurns.length,
          annotationCount: nextAnnotations.length,
          hasCode: searchFields.hasCode,
          previewPrompt: searchFields.previewPrompt,
        });
      }
    },
    [chat.id, onUpdateChatMeta],
  );

  const turns = useMemo(() => body?.turns || [], [body?.turns]);
  const annotations = useMemo(
    () => body?.annotations || [],
    [body?.annotations],
  );

  const annotationsByTurn = useMemo(() => {
    const map = new Map<string, AiMarginAnnotation[]>();
    for (const ann of annotations) {
      const list = map.get(ann.turnId) || [];
      list.push(ann);
      map.set(ann.turnId, list);
    }
    return map;
  }, [annotations]);

  const outlineItems = useMemo<AiOutlineItem[]>(() => {
    const items: AiOutlineItem[] = [];
    let qCount = 0;
    let aCount = 0;
    let nCount = 0;

    for (const turn of turns) {
      let badge = "T";
      if (turn.role === "user") {
        qCount += 1;
        badge = `Q${qCount}`;
      } else if (turn.role === "assistant") {
        aCount += 1;
        badge = `A${aCount}`;
      } else {
        nCount += 1;
        badge = `N${nCount}`;
      }
      const plain = stripHtmlToPlainText(turn.contentHtml);
      const turnLabel =
        plain.slice(0, 62) || (turn.role === "user" ? "Prompt" : "AI Reply");

      items.push({
        id: turn.id,
        kind: "turn",
        turnId: turn.id,
        turnRole: turn.role,
        badge,
        label: turnLabel,
        depth: 0,
      });

      if (!turn.collapsed && turn.role === "assistant") {
        const headings = extractHeadingsFromTurnHtml(turn.contentHtml);
        headings.forEach((h, hIdx) => {
          items.push({
            id: `${turn.id}::h${hIdx}`,
            kind: "heading",
            turnId: turn.id,
            badge: `H${h.level}`,
            label: h.text,
            depth: Math.min(3, Math.max(1, h.level)),
          });
        });
      }
    }
    return items;
  }, [turns]);

  useEffect(() => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;

    const handleScroll = () => {
      setIsScrolledDown(scroller.scrollTop > 120);
      const topThreshold = scroller.getBoundingClientRect().top + 130;
      const targets = scroller.querySelectorAll<HTMLElement>(
        "[data-ai-turn-id], [data-ai-heading-id]",
      );
      let currentId: string | null = outlineItems[0]?.id ?? null;
      targets.forEach((el) => {
        const rect = el.getBoundingClientRect();
        if (rect.top <= topThreshold) {
          currentId =
            el.getAttribute("data-ai-heading-id") ||
            el.getAttribute("data-ai-turn-id") ||
            currentId;
        }
      });
      setActiveOutlineId(currentId);
    };

    handleScroll();
    scroller.addEventListener("scroll", handleScroll, { passive: true });
    return () => scroller.removeEventListener("scroll", handleScroll);
  }, [outlineItems]);

  // Keyboard shortcuts: J / K jump turns, E edits focused turn, Esc closes edit/split, Cmd/Ctrl+Enter commits edit
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable ||
            target.closest(".ProseMirror")),
      );

      if (e.key === "Escape") {
        if (editingTurnId) {
          setEditingTurnId(null);
          setActiveEditor(null);
          e.preventDefault();
        } else if (splitTargetTurnId) {
          setSplitTargetTurnId(null);
          e.preventDefault();
        }
        return;
      }

      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && editingTurnId) {
        setEditingTurnId(null);
        setActiveEditor(null);
        e.preventDefault();
        return;
      }

      if (inEditable || turns.length === 0) return;

      if (e.key === "j" || e.key === "J") {
        e.preventDefault();
        const curIdx = focusedTurnId
          ? turns.findIndex((t) => t.id === focusedTurnId)
          : -1;
        const nextIdx = Math.min(turns.length - 1, curIdx + 1);
        const nextId = turns[nextIdx]?.id;
        if (nextId) {
          setFocusedTurnId(nextId);
          scrollContainerRef.current
            ?.querySelector<HTMLElement>(`[data-ai-turn-id="${nextId}"]`)
            ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      } else if (e.key === "k" || e.key === "K") {
        e.preventDefault();
        const curIdx = focusedTurnId
          ? turns.findIndex((t) => t.id === focusedTurnId)
          : turns.length;
        const prevIdx = Math.max(0, curIdx - 1);
        const prevId = turns[prevIdx]?.id;
        if (prevId) {
          setFocusedTurnId(prevId);
          scrollContainerRef.current
            ?.querySelector<HTMLElement>(`[data-ai-turn-id="${prevId}"]`)
            ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        }
      } else if (e.key === "e" || e.key === "E") {
        const targetId = focusedTurnId || turns[0]?.id;
        if (targetId) {
          e.preventDefault();
          setEditingTurnId(targetId);
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editingTurnId, splitTargetTurnId, focusedTurnId, turns]);

  const jumpToOutlineItem = (item: AiOutlineItem) => {
    const scroller = scrollContainerRef.current;
    if (!scroller) return;
    const selector =
      item.kind === "heading"
        ? `[data-ai-heading-id="${item.id}"]`
        : `[data-ai-turn-id="${item.turnId}"]`;
    const el = scroller.querySelector<HTMLElement>(selector);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      setActiveOutlineId(item.id);
      setFocusedTurnId(item.turnId);
    }
  };

  const jumpToTop = () => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
  };

  const updateTurn = (turnId: string, patch: Partial<AiConversationTurn>) => {
    const nextTurns = turns.map((t) =>
      t.id === turnId ? { ...t, ...patch } : t,
    );
    persistBody(nextTurns, annotations);
  };

  const toggleAllCollapsed = (
    mode: "expand" | "collapse-all" | "collapse-prompts",
  ) => {
    const nextTurns = turns.map((t) => {
      if (mode === "expand") return { ...t, collapsed: false };
      if (mode === "collapse-all") return { ...t, collapsed: true };
      return t.role === "user" ? { ...t, collapsed: true } : t;
    });
    persistBody(nextTurns, annotations, false);
  };

  const moveTurn = (turnId: string, direction: -1 | 1) => {
    const idx = turns.findIndex((t) => t.id === turnId);
    if (idx === -1) return;
    const targetIdx = idx + direction;
    if (targetIdx < 0 || targetIdx >= turns.length) return;
    const copy = [...turns];
    const [removed] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, removed);
    persistBody(copy, annotations);
  };

  const reorderTurnDrag = (draggedId: string, targetId: string) => {
    if (draggedId === targetId) return;
    const fromIdx = turns.findIndex((t) => t.id === draggedId);
    const toIdx = turns.findIndex((t) => t.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const copy = [...turns];
    const [removed] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, removed);
    persistBody(copy, annotations);
  };

  const insertTurnAfter = (afterTurnId: string | null, role: AiTurnRole) => {
    const newTurn: AiConversationTurn = {
      id: makeTurnId(),
      role,
      contentHtml: "<p></p>",
      createdAt: new Date().toISOString(),
    };
    const nextTurns = [...turns];
    if (!afterTurnId) {
      nextTurns.push(newTurn);
    } else {
      const idx = nextTurns.findIndex((t) => t.id === afterTurnId);
      nextTurns.splice(idx === -1 ? nextTurns.length : idx + 1, 0, newTurn);
    }
    persistBody(nextTurns, annotations);
    setFocusedTurnId(newTurn.id);
    setEditingTurnId(newTurn.id);
  };

  const applyStarterTemplate = (
    preset: "qa" | "review" | "research" | "empty",
  ) => {
    const now = new Date().toISOString();
    let created: AiConversationTurn[] = [];
    if (preset === "qa") {
      created = [
        { id: makeTurnId(), role: "user", contentHtml: "<p></p>", createdAt: now },
        { id: makeTurnId(), role: "assistant", contentHtml: "<p></p>", createdAt: now },
      ];
    } else if (preset === "review") {
      created = [
        {
          id: makeTurnId(),
          role: "user",
          contentHtml: "<p><strong>Original Prompt:</strong> </p>",
          createdAt: now,
        },
        {
          id: makeTurnId(),
          role: "note",
          contentHtml: "<p><strong>Review Notes:</strong> </p>",
          createdAt: now,
        },
        {
          id: makeTurnId(),
          role: "assistant",
          contentHtml: "<p></p>",
          createdAt: now,
        },
      ];
    } else if (preset === "research") {
      created = [
        { id: makeTurnId(), role: "user", contentHtml: "<p></p>", createdAt: now },
        { id: makeTurnId(), role: "assistant", contentHtml: "<p></p>", createdAt: now },
        {
          id: makeTurnId(),
          role: "note",
          contentHtml: "<p><strong>Key Takeaways:</strong> </p>",
          createdAt: now,
        },
      ];
    } else {
      created = [
        { id: makeTurnId(), role: "user", contentHtml: "<p></p>", createdAt: now },
      ];
    }
    persistBody(created, annotations);
    if (created[0]) {
      setFocusedTurnId(created[0].id);
      setEditingTurnId(created[0].id);
    }
  };

  const handleQuickPasteFill = () => {
    const text = quickPasteText.trim();
    if (!text) return;
    const parsed = parseConversationTranscript(text, { splitMode: "auto" });
    if (parsed.turns.length === 0) return;

    const now = new Date().toISOString();
    const nextTurns: AiConversationTurn[] = parsed.turns.map((d) => ({
      id: d.id,
      role: d.role,
      contentHtml: d.contentHtml,
      thinkingText: d.thinkingText,
      sources: d.sources?.length ? d.sources : undefined,
      collapsed: d.collapsed,
      createdAt: now,
    }));

    const searchFields = buildSearchFieldsForChat(nextTurns, annotations);
    const nextBody: AiChatBodyRecord = {
      chatId: chat.id,
      turns: nextTurns,
      annotations,
      searchText: searchFields.searchText,
      searchPromptText: searchFields.searchPromptText,
      searchReplyText: searchFields.searchReplyText,
      updatedAt: now,
    };
    setBody(nextBody);
    void aiVaultDb.saveBody(nextBody);
    emitSyncBodyDirty("ai", chat.id);

    const metaPatch: Partial<Omit<AiChatRecord, "id" | "createdAt">> = {
      turnCount: nextTurns.length,
      annotationCount: annotations.length,
      hasCode: searchFields.hasCode,
      previewPrompt: searchFields.previewPrompt,
    };
    if (
      (!chat.title || chat.title === "Untitled AI Chat") &&
      parsed.suggestedTitle
    ) {
      metaPatch.title = parsed.suggestedTitle;
    }
    if (parsed.detectedPlatform !== "other" && chat.platform === "chatgpt") {
      metaPatch.platform = parsed.detectedPlatform;
    }
    if (!chat.model && parsed.suggestedModel) {
      metaPatch.model = parsed.suggestedModel;
    }
    if (!chat.topic && parsed.suggestedTopic) {
      metaPatch.topic = parsed.suggestedTopic;
    }
    if (parsed.suggestedDate && !chat.chatDate) {
      metaPatch.chatDate = parsed.suggestedDate;
    }
    if (parsed.suggestedTags.length > 0 && chat.tags.length === 0) {
      metaPatch.tags = parsed.suggestedTags;
    }
    if (parsed.sourceUrl && !chat.sourceUrl) {
      metaPatch.sourceUrl = parsed.sourceUrl;
    }

    onUpdateChatMeta(chat.id, metaPatch);
    setQuickPasteText("");
    onNotify(`Parsed ${nextTurns.length} turns`, "success");
  };

  const handleSubmitComposer = (autoDetectMultiTurn = false) => {
    const raw = composerText.trim();
    if (!raw) return;

    const now = new Date().toISOString();
    let newTurns: AiConversationTurn[] = [];

    if (autoDetectMultiTurn) {
      const parsed = parseConversationTranscript(raw, { splitMode: "auto" });
      newTurns = parsed.turns.map((d) => ({
        id: d.id,
        role: d.role,
        contentHtml: d.contentHtml,
        thinkingText: d.thinkingText,
        sources: d.sources?.length ? d.sources : undefined,
        collapsed: d.collapsed,
        createdAt: now,
      }));
    } else {
      newTurns = [
        {
          id: makeTurnId(),
          role: composerRole,
          contentHtml: markdownToRichHtml(raw),
          createdAt: now,
        },
      ];
    }

    if (newTurns.length === 0) return;
    const nextTurns = [...turns, ...newTurns];
    persistBody(nextTurns, annotations);
    setComposerText("");
    if (!autoDetectMultiTurn) {
      setComposerRole((prev) =>
        prev === "user" ? "assistant" : prev === "assistant" ? "user" : "user",
      );
    }
    const lastId = newTurns[newTurns.length - 1]?.id;
    if (lastId) {
      setFocusedTurnId(lastId);
      window.setTimeout(() => {
        scrollContainerRef.current
          ?.querySelector<HTMLElement>(`[data-ai-turn-id="${lastId}"]`)
          ?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 40);
    }
  };

  const mergeWithNextTurn = (turnId: string) => {
    const idx = turns.findIndex((t) => t.id === turnId);
    if (idx === -1 || idx >= turns.length - 1) return;
    const cur = turns[idx];
    const next = turns[idx + 1];
    const mergedHtml = `${cur.contentHtml || ""}\n${next.contentHtml || ""}`;
    const mergedThinking =
      [cur.thinkingText, next.thinkingText].filter(Boolean).join("\n\n") ||
      undefined;
    const mergedSources = [...(cur.sources || []), ...(next.sources || [])];

    const updatedTurn: AiConversationTurn = {
      ...cur,
      contentHtml: mergedHtml,
      thinkingText: mergedThinking,
      sources: mergedSources.length > 0 ? mergedSources : undefined,
    };
    const nextTurns = [
      ...turns.slice(0, idx),
      updatedTurn,
      ...turns.slice(idx + 2),
    ];
    const nextAnnotations = annotations.map((a) =>
      a.turnId === next.id ? { ...a, turnId: cur.id } : a,
    );
    persistBody(nextTurns, nextAnnotations);
    onNotify("Merged turn with next block", "success");
  };

  const deleteTurn = (turnId: string) => {
    const idx = turns.findIndex((t) => t.id === turnId);
    if (idx === -1) return;
    const target = turns[idx];
    const removedAnns = annotations.filter((a) => a.turnId === turnId);
    setDeletedTurnUndo({ turn: target, index: idx, annotations: removedAnns });
    if (editingTurnId === turnId) {
      setEditingTurnId(null);
      setActiveEditor(null);
    }
    persistBody(
      turns.filter((t) => t.id !== turnId),
      annotations.filter((a) => a.turnId !== turnId),
    );
  };

  const undoDeleteTurn = () => {
    if (!deletedTurnUndo) return;
    const copy = [...turns];
    copy.splice(
      Math.min(deletedTurnUndo.index, copy.length),
      0,
      deletedTurnUndo.turn,
    );
    persistBody(copy, [...annotations, ...deletedTurnUndo.annotations]);
    setDeletedTurnUndo(null);
  };

  const confirmSplitTurnAt = (turnId: string, splitIdx: number) => {
    const idx = turns.findIndex((t) => t.id === turnId);
    if (idx === -1) return;
    const turn = turns[idx];
    const blocks = getSplitBlocks(turn.contentHtml);
    if (blocks.length < 2) return;
    const clamped = Math.max(1, Math.min(blocks.length - 1, splitIdx));
    const firstHtml = blocks.slice(0, clamped).join("");
    const secondHtml = blocks.slice(clamped).join("");

    const firstTurn: AiConversationTurn = {
      ...turn,
      contentHtml: firstHtml,
    };
    const secondTurn: AiConversationTurn = {
      id: makeTurnId(),
      role: turn.role,
      contentHtml: secondHtml,
      createdAt: new Date().toISOString(),
    };
    const nextTurns = [
      ...turns.slice(0, idx),
      firstTurn,
      secondTurn,
      ...turns.slice(idx + 1),
    ];
    persistBody(nextTurns, annotations);
    setSplitTargetTurnId(null);
    onNotify("Split into two turns", "success");
  };

  const handleCopyTurnMarkdown = (turn: AiConversationTurn) => {
    const md = richHtmlToMarkdown(turn.contentHtml);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(md);
      setCopiedTurnId(turn.id);
      window.setTimeout(() => {
        setCopiedTurnId((cur) => (cur === turn.id ? null : cur));
      }, 1500);
    }
  };

  const handleCopyWholeThread = () => {
    const md = exportAiChatToMarkdown(chat, turns, annotations);
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(md);
      onNotify("Copied full conversation as Markdown", "success");
    }
  };

  const createMarginAnnotation = (
    turnId: string,
    quoteText: string,
    color: AiMarginAnnotationColor,
    applyInEditor?: (annotationId: string, color: AiMarginAnnotationColor) => void,
  ) => {
    const id = makeTurnId();
    const now = new Date().toISOString();
    const newAnn: AiMarginAnnotation = {
      id,
      turnId,
      quoteText: quoteText.slice(0, 220),
      comment: "",
      color,
      createdAt: now,
      updatedAt: now,
    };

    let nextTurns = turns;
    if (applyInEditor) {
      applyInEditor(id, color);
    } else {
      nextTurns = turns.map((t) =>
        t.id === turnId
          ? {
              ...t,
              contentHtml: wrapQuoteInHtmlWithMark(
                t.contentHtml,
                quoteText,
                id,
                color,
              ),
            }
          : t,
      );
    }

    persistBody(nextTurns, [...annotations, newAnn]);
    setActiveAnnotationId(id);
    if (!inspectorOpenDesktop && typeof window !== "undefined" && window.innerWidth >= 1024) {
      onInspectorTabChange("highlights");
      onToggleInspectorDesktop();
    } else {
      onInspectorTabChange("highlights");
    }
  };

  const updateAnnotation = (
    annId: string,
    patch: Partial<AiMarginAnnotation>,
  ) => {
    const target = annotations.find((a) => a.id === annId);
    if (!target) return;
    const nextAnnotations = annotations.map((a) =>
      a.id === annId
        ? { ...a, ...patch, updatedAt: new Date().toISOString() }
        : a,
    );
    let nextTurns = turns;
    if (patch.color && patch.color !== target.color) {
      nextTurns = turns.map((t) =>
        t.id === target.turnId
          ? {
              ...t,
              contentHtml: updateAnnotationColorInHtml(
                t.contentHtml,
                annId,
                patch.color!,
              ),
            }
          : t,
      );
    }
    persistBody(nextTurns, nextAnnotations);
  };

  const deleteAnnotation = (annId: string) => {
    const target = annotations.find((a) => a.id === annId);
    if (!target) return;
    const nextTurns = turns.map((t) =>
      t.id === target.turnId
        ? {
            ...t,
            contentHtml: removeAnnotationMarkFromHtml(t.contentHtml, annId),
          }
        : t,
    );
    persistBody(
      nextTurns,
      annotations.filter((a) => a.id !== annId),
    );
    if (activeAnnotationId === annId) setActiveAnnotationId(null);
  };

  const handleSendHighlightsToNote = () => {
    if (annotations.length === 0) return;
    const listHtml = annotations
      .map(
        (a) =>
          `<blockquote><p>${a.quoteText}</p></blockquote>${
            a.comment ? `<p>${a.comment}</p>` : ""
          }`,
      )
      .join("\n");
    onSendToNote(
      chat,
      turns,
      `${chat.title || "AI Chat"} — Highlights`,
      listHtml,
    );
  };

  const handleExportMarkdown = () => {
    const md = exportAiChatToMarkdown(chat, turns, annotations);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(chat.title || "ai-chat").replace(/[^\w.-]+/g, "_")}.md`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    const payload = {
      format: "kanso-ai-vault-v1",
      exportedAt: new Date().toISOString(),
      items: [
        {
          meta: chat,
          body: body ?? {
            chatId: chat.id,
            turns,
            annotations,
            searchText: "",
            updatedAt: new Date().toISOString(),
          },
        },
      ],
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(chat.title || "ai-chat").replace(/[^\w.-]+/g, "_")}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const platformInfo = AI_PLATFORM_META[chat.platform] || AI_PLATFORM_META.other;
  const folderBreadcrumb = useMemo(
    () => getAiFolderBreadcrumb(folders, chat.folderId),
    [folders, chat.folderId],
  );
  const linkedCount =
    (chat.linkedNoteIds?.length || 0) + (chat.linkedBookIds?.length || 0);
  const inspectorCount = linkedCount + annotations.length;
  const fontFamilyStyle =
    readerFont === "serif"
      ? "var(--font-serif, Georgia, serif)"
      : readerFont === "mono"
        ? "var(--kanso-font-mono, ui-monospace, monospace)"
        : "inherit";

  const composerLooksMultiTurn = useMemo(() => {
    const t = composerText.trim();
    if (!t) return false;
    return (
      /^(?:You said|ChatGPT said|Claude said|Gemini said|##\s+(?:User|Assistant))/im.test(
        t,
      ) || /\n---\n/.test(t)
    );
  }, [composerText]);

  let qNum = 0;
  let aNum = 0;
  let nNum = 0;

  return (
    <div className="flex-1 min-h-0 flex overflow-hidden">
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden relative">
        {/* Streamlined 4-Zone Top Header Bar */}
        <header
          className="h-12 px-3 sm:px-5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{
            backgroundColor: "var(--bg-surface)",
            borderColor: "var(--border-subtle)",
          }}
        >
          {/* Left Zone: Sidebar Toggle + Breadcrumb + Favorite */}
          <div className="flex items-center gap-2 min-w-0">
            {sidebarCollapsedDesktop && (
              <button
                type="button"
                onClick={onExpandDesktopSidebar}
                title="Show AI Vault sidebar"
                aria-label="Show AI Vault sidebar"
                className="hidden lg:flex h-8 w-8 items-center justify-center rounded-lg border hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                onUpdateChatMeta(chat.id, { favorite: !chat.favorite })
              }
              title={chat.favorite ? "Remove favorite" : "Mark favorite"}
              aria-label="Toggle favorite"
              className="h-7 w-7 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer shrink-0"
            >
              <Star
                className={`w-4 h-4 ${
                  chat.favorite ? "fill-amber-400 text-amber-400" : ""
                }`}
                style={{ color: chat.favorite ? undefined : "var(--text-muted)" }}
              />
            </button>

            <div
              className="flex items-center gap-1.5 text-xs min-w-0 truncate"
              style={{ color: "var(--text-muted)" }}
            >
              <span className="hidden sm:inline shrink-0">
                {folderBreadcrumb.length > 0
                  ? folderBreadcrumb.map((f) => f.name).join(" / ")
                  : "Unfiled"}
              </span>
              <span className="hidden sm:inline shrink-0" aria-hidden="true">
                /
              </span>
              <span
                className="font-medium truncate"
                style={{ color: "var(--text-secondary)" }}
              >
                {chat.title || "Untitled AI Chat"}
              </span>
            </div>
          </div>

          {/* Right Zone: Display Popover, Inspector Toggle, More Menu */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Display Aa Popover */}
            <div className="relative" data-ai-popover-root>
              <button
                type="button"
                onClick={() => {
                  setDisplayPopoverOpen((v) => !v);
                  setMoreMenuOpen(false);
                }}
                title="Display typography & layout"
                className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: displayPopoverOpen
                    ? "var(--accent-soft)"
                    : "transparent",
                  borderColor: displayPopoverOpen
                    ? "var(--accent)"
                    : "var(--border-subtle)",
                  color: displayPopoverOpen
                    ? "var(--accent)"
                    : "var(--text-secondary)",
                }}
              >
                <Type className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Display</span>
              </button>

              {displayPopoverOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-60 rounded-xl border p-3 space-y-3 z-40 text-xs"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <div className="space-y-1.5">
                    <div
                      className="text-[11px] font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Font Family
                    </div>
                    <div
                      className="grid grid-cols-3 gap-1 p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      {(["sans", "serif", "mono"] as AiReaderFont[]).map(
                        (f) => (
                          <button
                            key={f}
                            type="button"
                            onClick={() => onReaderFontChange(f)}
                            className="py-1 rounded-md text-[11px] font-medium capitalize cursor-pointer"
                            style={{
                              backgroundColor:
                                readerFont === f
                                  ? "var(--bg-surface)"
                                  : "transparent",
                              color:
                                readerFont === f
                                  ? "var(--accent)"
                                  : "var(--text-secondary)",
                            }}
                          >
                            {f}
                          </button>
                        ),
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div
                      className="text-[11px] font-medium"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Reading Width
                    </div>
                    <div
                      className="grid grid-cols-2 gap-1 p-0.5 rounded-lg border"
                      style={{
                        backgroundColor: "var(--bg-surface-subtle)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onReaderWidthChange("normal")}
                        className="py-1 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor:
                            readerWidth === "normal"
                              ? "var(--bg-surface)"
                              : "transparent",
                          color:
                            readerWidth === "normal"
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        <Minimize2 className="w-3 h-3" />
                        <span>Focused</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onReaderWidthChange("wide")}
                        className="py-1 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                        style={{
                          backgroundColor:
                            readerWidth === "wide"
                              ? "var(--bg-surface)"
                              : "transparent",
                          color:
                            readerWidth === "wide"
                              ? "var(--accent)"
                              : "var(--text-secondary)",
                        }}
                      >
                        <Maximize2 className="w-3 h-3" />
                        <span>Wide</span>
                      </button>
                    </div>
                  </div>

                  {turns.length > 0 && (
                    <div
                      className="pt-2 border-t flex items-center justify-between gap-2"
                      style={{ borderColor: "var(--border-subtle)" }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          toggleAllCollapsed("collapse-prompts");
                          setDisplayPopoverOpen(false);
                        }}
                        className="text-[11px] hover:underline cursor-pointer"
                        style={{ color: "var(--text-secondary)" }}
                      >
                        Collapse prompts
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          toggleAllCollapsed("expand");
                          setDisplayPopoverOpen(false);
                        }}
                        className="text-[11px] hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        Expand all
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Unified Inspector Toggle */}
            <button
              type="button"
              onClick={() => {
                if (typeof window !== "undefined" && window.innerWidth < 1024) {
                  setMobileInspectorOpen(true);
                } else {
                  onToggleInspectorDesktop();
                }
              }}
              className="h-8 px-2.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: inspectorOpenDesktop
                  ? "var(--accent-soft)"
                  : "transparent",
                borderColor: inspectorOpenDesktop
                  ? "var(--accent)"
                  : "var(--border-subtle)",
                color: inspectorOpenDesktop
                  ? "var(--accent)"
                  : "var(--text-secondary)",
              }}
              title="Toggle Inspector (Outline, Highlights & Links)"
            >
              <PanelRight className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Inspector</span>
              {inspectorCount > 0 && (
                <span className="font-mono tabular-nums text-[10.5px] opacity-80">
                  {inspectorCount}
                </span>
              )}
            </button>

            {/* Overflow More Menu */}
            <div className="relative" data-ai-popover-root>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen((v) => !v);
                  setDisplayPopoverOpen(false);
                }}
                aria-label="Conversation actions"
                title="More actions"
                className="h-8 w-8 flex items-center justify-center rounded-lg border hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                style={{
                  borderColor: "var(--border-subtle)",
                  color: "var(--text-secondary)",
                }}
              >
                <MoreHorizontal className="w-4 h-4" />
              </button>

              {moreMenuOpen && (
                <div
                  className="absolute right-0 top-full mt-1.5 w-52 rounded-xl border p-1.5 z-40 text-xs space-y-0.5"
                  style={{
                    backgroundColor: "var(--bg-elevated)",
                    borderColor: "var(--border-strong)",
                    boxShadow: "var(--shadow-popover)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onRequestAppendModal(chat);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                  >
                    <Plus className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                    <span>Append Markdown / Turns</span>
                  </button>

                  {turns.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          handleCopyWholeThread();
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      >
                        <Copy className="w-3.5 h-3.5 opacity-75" />
                        <span>Copy Thread (Markdown)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          onSendToNote(
                            chat,
                            turns,
                            chat.title || "AI Conversation Note",
                            buildNoteHtmlFromAiTurns(chat, turns),
                          );
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      >
                        <FileText className="w-3.5 h-3.5" style={{ color: "var(--accent)" }} />
                        <span>Send Thread to Note</span>
                      </button>

                      <div
                        className="my-1 border-t"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />

                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          handleExportMarkdown();
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      >
                        <Download className="w-3.5 h-3.5 opacity-75" />
                        <span>Export Markdown (.md)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          handleExportJson();
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                      >
                        <Download className="w-3.5 h-3.5 opacity-75" />
                        <span>Export JSON Backup</span>
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onRequestRepopulate(chat);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                  >
                    <Upload className="w-3.5 h-3.5 opacity-75" />
                    <span>Replace Transcript...</span>
                  </button>

                  <div
                    className="my-1 border-t"
                    style={{ borderColor: "var(--border-subtle)" }}
                  />

                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      onDeleteChat(chat);
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                    style={{ color: "var(--danger)" }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Conversation</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Editorial Reader Canvas + Floating Compact Outline */}
        <div
          ref={scrollContainerRef}
          onClick={() => {
            if (editingTurnId) {
              setEditingTurnId(null);
              setActiveEditor(null);
            }
          }}
          className="flex-1 min-h-0 overflow-y-auto px-4 sm:px-6 lg:px-10 py-6 relative"
        >
          <div className="flex items-start justify-center gap-6">
            <div
              className={`w-full transition-[max-width] duration-200 ${
                readerWidth === "wide" ? "max-w-[1000px]" : "max-w-[740px]"
              }`}
              style={{ fontFamily: fontFamilyStyle }}
            >
              {/* Title + Quiet Notion-Style Inline Property Strip */}
              <div className="mb-7 space-y-2.5">
                <input
                  type="text"
                  value={chat.title}
                  onChange={(e) =>
                    onUpdateChatMeta(chat.id, { title: e.target.value })
                  }
                  placeholder="Untitled AI Chat"
                  className="w-full bg-transparent font-display text-2xl sm:text-[30px] font-semibold tracking-tight outline-none"
                  style={{ color: "var(--text-primary)" }}
                />

                {/* Quiet Unboxed Clickable Inline Properties */}
                <div
                  className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs"
                  style={{ color: "var(--text-muted)" }}
                >
                  {/* Platform & Model Popover */}
                  <div className="relative" data-ai-popover-root>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingProp((p) =>
                          p === "platform" ? null : "platform",
                        )
                      }
                      className="inline-flex items-center gap-1.5 font-medium rounded-md px-1.5 py-0.5 -ml-1.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                      style={{ color: "var(--text-secondary)" }}
                      title="Change platform or model"
                    >
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: platformInfo.dotColor }}
                      />
                      <span>
                        {platformInfo.label}
                        {chat.model ? ` · ${chat.model}` : ""}
                      </span>
                    </button>

                    {editingProp === "platform" && (
                      <div
                        className="absolute left-0 top-full mt-1 w-64 rounded-xl border p-2.5 space-y-2 z-30"
                        style={{
                          backgroundColor: "var(--bg-elevated)",
                          borderColor: "var(--border-strong)",
                          boxShadow: "var(--shadow-popover)",
                        }}
                      >
                        <select
                          value={chat.platform}
                          onChange={(e) =>
                            onUpdateChatMeta(chat.id, {
                              platform: e.target.value as AiPlatform,
                            })
                          }
                          className="w-full h-7 px-2 rounded-md border text-xs outline-none"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        >
                          {AI_PLATFORM_LIST.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={chat.model}
                          onChange={(e) =>
                            onUpdateChatMeta(chat.id, { model: e.target.value })
                          }
                          placeholder="Model name (e.g. Claude 3.7 Sonnet)"
                          className="w-full h-7 px-2 rounded-md border text-xs outline-none focus:border-[var(--accent)]"
                          style={{
                            backgroundColor: "var(--bg-canvas)",
                            borderColor: "var(--border-subtle)",
                          }}
                        />
                      </div>
                    )}
                  </div>

                  <span aria-hidden="true">·</span>

                  {/* Inline Date Picker */}
                  <label className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer">
                    <span className="font-mono tabular-nums">
                      {chat.chatDate
                        ? formatAiChatDate(chat.chatDate)
                        : "Set date"}
                    </span>
                    <input
                      type="date"
                      value={chat.chatDate || ""}
                      onChange={(e) =>
                        onUpdateChatMeta(chat.id, {
                          chatDate: e.target.value || null,
                        })
                      }
                      className="sr-only"
                    />
                  </label>

                  <span aria-hidden="true">·</span>

                  {/* Inline Folder Picker */}
                  <label className="inline-flex items-center gap-1 rounded-md px-1 py-0.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer">
                    <FolderOpen className="w-3 h-3 opacity-70" />
                    <select
                      value={chat.folderId || ""}
                      onChange={(e) =>
                        onUpdateChatMeta(chat.id, {
                          folderId: e.target.value || null,
                        })
                      }
                      className="bg-transparent text-xs outline-none cursor-pointer"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      <option value="">Unfiled</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <span aria-hidden="true">·</span>

                  {/* Inline Topic */}
                  <div className="relative" data-ai-popover-root>
                    {editingProp === "topic" ? (
                      <input
                        type="text"
                        value={chat.topic || ""}
                        onChange={(e) =>
                          onUpdateChatMeta(chat.id, { topic: e.target.value })
                        }
                        onBlur={() => setEditingProp(null)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") setEditingProp(null);
                        }}
                        autoFocus
                        placeholder="Topic..."
                        className="h-6 px-2 rounded border text-xs bg-transparent outline-none focus:border-[var(--accent)]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingProp("topic")}
                        className="rounded-md px-1 py-0.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                      >
                        {chat.topic || "+ Topic"}
                      </button>
                    )}
                  </div>

                  <span aria-hidden="true">·</span>

                  <span className="font-mono tabular-nums">
                    {turns.length} {turns.length === 1 ? "turn" : "turns"}
                  </span>

                  {/* Inline Source URL */}
                  <div className="relative flex items-center gap-1" data-ai-popover-root>
                    {chat.sourceUrl && (
                      <a
                        href={chat.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={chat.sourceUrl}
                        className="inline-flex items-center gap-1 hover:underline"
                        style={{ color: "var(--accent)" }}
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>Source</span>
                      </a>
                    )}
                    {editingProp === "sourceUrl" ? (
                      <input
                        type="url"
                        value={chat.sourceUrl || ""}
                        onChange={(e) =>
                          onUpdateChatMeta(chat.id, {
                            sourceUrl: e.target.value,
                          })
                        }
                        onBlur={() => setEditingProp(null)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") setEditingProp(null);
                        }}
                        autoFocus
                        placeholder="https://..."
                        className="h-6 w-48 px-2 rounded border text-xs font-mono bg-transparent outline-none focus:border-[var(--accent)]"
                        style={{ borderColor: "var(--border-subtle)" }}
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditingProp("sourceUrl")}
                        className="rounded px-1 py-0.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                        title="Edit source link"
                      >
                        {chat.sourceUrl ? "Edit URL" : "+ Source"}
                      </button>
                    )}
                  </div>

                  {/* Inline Unboxed Tags */}
                  {chat.tags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() =>
                        onUpdateChatMeta(chat.id, {
                          tags: chat.tags.filter((t) => t !== tag),
                        })
                      }
                      title="Click to remove tag"
                      className="font-mono hover:line-through cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      #{tag}
                    </button>
                  ))}

                  {addingTag ? (
                    <input
                      type="text"
                      value={tagDraft}
                      onChange={(e) => setTagDraft(e.target.value)}
                      onBlur={() => setAddingTag(false)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === ",") {
                          e.preventDefault();
                          const clean = tagDraft.trim().replace(/^#/, "");
                          if (clean && !chat.tags.includes(clean)) {
                            onUpdateChatMeta(chat.id, {
                              tags: [...chat.tags, clean],
                            });
                          }
                          setTagDraft("");
                          setAddingTag(false);
                        } else if (e.key === "Escape") {
                          setAddingTag(false);
                        }
                      }}
                      autoFocus
                      placeholder="tag..."
                      className="h-6 w-24 px-1.5 rounded border text-[11px] bg-transparent outline-none focus:border-[var(--accent)]"
                      style={{ borderColor: "var(--border-subtle)" }}
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={() => setAddingTag(true)}
                      className="rounded px-1 py-0.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                    >
                      + Tag
                    </button>
                  )}
                </div>
              </div>

              {/* Undo Turn Delete Banner */}
              {deletedTurnUndo && (
                <div
                  className="mb-5 rounded-xl border px-3.5 py-2 flex items-center justify-between gap-3 text-xs"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--accent)",
                  }}
                >
                  <span>Turn removed from conversation.</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={undoDeleteTurn}
                      className="font-semibold inline-flex items-center gap-1 cursor-pointer"
                      style={{ color: "var(--accent)" }}
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      <span>Undo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletedTurnUndo(null)}
                      className="text-[11px] cursor-pointer"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              )}

              {/* Zero-Friction Empty / Draft Thread Quick-Start Canvas */}
              {bodyLoaded && turns.length === 0 && (
                <div
                  className="rounded-2xl border p-5 sm:p-6 space-y-5 mb-6"
                  style={{
                    backgroundColor: "var(--bg-surface)",
                    borderColor: "var(--border-subtle)",
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-display text-sm font-semibold">
                        Start writing or paste a Markdown transcript
                      </h2>
                      <button
                        type="button"
                        onClick={() => onRequestRepopulate(chat)}
                        className="text-xs font-medium inline-flex items-center gap-1 hover:underline cursor-pointer"
                        style={{ color: "var(--accent)" }}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        <span>Import File (.md / .json)</span>
                      </button>
                    </div>
                    <p
                      className="text-xs leading-relaxed"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Paste a full ChatGPT, Claude, Gemini, or Markdown thread below to parse turns instantly — or pick a starter layout. (If synced without AI chat bodies, turn on &ldquo;Sync AI Chat Transcripts&rdquo; in Settings → Sync.)
                    </p>
                  </div>

                  {/* Quick Paste Bar */}
                  <div className="space-y-2">
                    <textarea
                      value={quickPasteText}
                      onChange={(e) => setQuickPasteText(e.target.value)}
                      onKeyDown={(e) => {
                        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                          e.preventDefault();
                          handleQuickPasteFill();
                        }
                      }}
                      rows={5}
                      placeholder={`Paste Markdown or copied chat here...\n\nYou said:\nHow should we structure local sync?\n\nClaude said:\nKeep metadata lightweight and shard heavy bodies...`}
                      className="w-full p-3 rounded-xl border text-xs font-mono leading-relaxed outline-none focus:border-[var(--accent)] resize-y"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    />
                    {quickPasteText.trim() && (
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setQuickPasteText("")}
                          className="h-8 px-3 rounded-lg border text-xs cursor-pointer"
                          style={{
                            borderColor: "var(--border-subtle)",
                            color: "var(--text-secondary)",
                          }}
                        >
                          Clear
                        </button>
                        <button
                          type="button"
                          onClick={handleQuickPasteFill}
                          className="h-8 px-3.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{
                            backgroundColor: "var(--accent)",
                            color: "var(--accent-fg)",
                          }}
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Parse & Fill Thread</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Starter Preset Buttons */}
                  <div
                    className="pt-3 border-t flex flex-wrap items-center gap-2"
                    style={{ borderColor: "var(--border-subtle)" }}
                  >
                    <span
                      className="text-[11px] font-medium mr-1"
                      style={{ color: "var(--text-muted)" }}
                    >
                      Or start with:
                    </span>
                    <button
                      type="button"
                      onClick={() => applyStarterTemplate("qa")}
                      className="h-7 px-2.5 rounded-lg border text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      Q&amp;A Pair
                    </button>
                    <button
                      type="button"
                      onClick={() => applyStarterTemplate("review")}
                      className="h-7 px-2.5 rounded-lg border text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      Prompt Review
                    </button>
                    <button
                      type="button"
                      onClick={() => applyStarterTemplate("research")}
                      className="h-7 px-2.5 rounded-lg border text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      Research Synthesis
                    </button>
                    <button
                      type="button"
                      onClick={() => applyStarterTemplate("empty")}
                      className="h-7 px-2.5 rounded-lg border text-xs font-medium hover:border-[var(--accent)] cursor-pointer"
                      style={{
                        backgroundColor: "var(--bg-canvas)",
                        borderColor: "var(--border-subtle)",
                      }}
                    >
                      Single Turn
                    </button>
                  </div>
                </div>
              )}

              {/* Calm Editorial Dialogue Turns */}
              <div className="space-y-5 pb-12">
                {turns.map((turn, idx) => {
                  const isUser = turn.role === "user";
                  const isPersonalNote = turn.role === "note";
                  const isEditing = editingTurnId === turn.id;
                  const isFocused = focusedTurnId === turn.id;
                  const isSplitting = splitTargetTurnId === turn.id;
                  const turnAnns = annotationsByTurn.get(turn.id) || [];

                  let roleBadge = "";
                  let roleLabel = "";
                  if (isUser) {
                    qNum += 1;
                    roleBadge = `Q${qNum}`;
                    roleLabel = "You";
                  } else if (turn.role === "assistant") {
                    aNum += 1;
                    roleBadge = `A${aNum}`;
                    roleLabel = chat.model || platformInfo.label;
                  } else {
                    nNum += 1;
                    roleBadge = `N${nNum}`;
                    roleLabel = "Personal Note";
                  }

                  const longPrompt = isLongPromptTurn(turn);
                  const isPromptExpanded = Boolean(expandedPromptIds[turn.id]);
                  const showPromptFade =
                    !isEditing && !turn.collapsed && longPrompt && !isPromptExpanded;

                  const splitBlocks = isSplitting
                    ? getSplitBlocks(turn.contentHtml)
                    : [];

                  return (
                    <article
                      key={turn.id}
                      data-ai-turn-id={turn.id}
                      draggable={!isEditing && !isSplitting}
                      onDragStart={(e) => {
                        if (isEditing || isSplitting) return;
                        e.dataTransfer.setData("text/plain", turn.id);
                        setDraggingTurnId(turn.id);
                      }}
                      onDragEnd={() => setDraggingTurnId(null)}
                      onDragOver={(e) => {
                        if (draggingTurnId && draggingTurnId !== turn.id) {
                          e.preventDefault();
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggingTurnId && draggingTurnId !== turn.id) {
                          reorderTurnDrag(draggingTurnId, turn.id);
                        }
                        setDraggingTurnId(null);
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        setFocusedTurnId(turn.id);
                        if (editingTurnId && editingTurnId !== turn.id) {
                          setEditingTurnId(null);
                          setActiveEditor(null);
                        }
                      }}
                      className={`group rounded-2xl transition-colors ${
                        isUser || isPersonalNote ? "border px-4 py-3.5" : "py-2 px-1"
                      }`}
                      style={{
                        backgroundColor: isUser
                          ? "var(--bg-surface-subtle)"
                          : isPersonalNote
                            ? "color-mix(in srgb, var(--accent-soft) 38%, var(--bg-surface))"
                            : "transparent",
                        borderColor: isEditing
                          ? "var(--accent)"
                          : isFocused && !isUser && !isPersonalNote
                            ? "var(--border-subtle)"
                            : isUser || isPersonalNote
                              ? "var(--border-subtle)"
                              : "transparent",
                        boxShadow:
                          isFocused && !isEditing
                            ? "0 0 0 1px color-mix(in srgb, var(--accent) 28%, transparent)"
                            : undefined,
                        opacity: draggingTurnId === turn.id ? 0.55 : 1,
                      }}
                    >
                      {/* Clean Turn Header + 3-Action Hover Bar */}
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            title="Drag to reorder turn"
                            className="hidden sm:inline-flex items-center opacity-0 group-hover:opacity-65 cursor-grab"
                            style={{ color: "var(--text-muted)" }}
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </span>

                          <button
                            type="button"
                            onClick={() =>
                              updateTurn(turn.id, { collapsed: !turn.collapsed })
                            }
                            title={turn.collapsed ? "Expand turn" : "Collapse turn"}
                            className="inline-flex items-center gap-1 text-xs cursor-pointer"
                            style={{ color: "var(--text-muted)" }}
                          >
                            {turn.collapsed ? (
                              <ChevronRight className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>

                          {/* 1-Click Role Switcher Popover */}
                          <div className="relative" data-ai-popover-root>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenRoleMenuTurnId((cur) =>
                                  cur === turn.id ? null : turn.id,
                                )
                              }
                              title="Click to change turn role (You / AI / Note)"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold rounded-md px-1.5 py-0.5 hover:bg-[var(--bg-surface-hover)] cursor-pointer transition-colors"
                              style={{
                                color:
                                  isUser || isPersonalNote
                                    ? "var(--accent)"
                                    : "var(--text-primary)",
                              }}
                            >
                              <span className="font-mono text-[11px] opacity-80">
                                {roleBadge}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{roleLabel}</span>
                            </button>

                            {openRoleMenuTurnId === turn.id && (
                              <div
                                className="absolute left-0 top-full mt-1 w-40 rounded-xl border p-1 z-30 text-xs space-y-0.5"
                                style={{
                                  backgroundColor: "var(--bg-elevated)",
                                  borderColor: "var(--border-strong)",
                                  boxShadow: "var(--shadow-popover)",
                                }}
                              >
                                {(
                                  [
                                    { role: "user", label: "You (Prompt)" },
                                    {
                                      role: "assistant",
                                      label: chat.model || platformInfo.label,
                                    },
                                    { role: "note", label: "Personal Note" },
                                  ] as Array<{ role: AiTurnRole; label: string }>
                                ).map((opt) => (
                                  <button
                                    key={opt.role}
                                    type="button"
                                    onClick={() => {
                                      updateTurn(turn.id, { role: opt.role });
                                      setOpenRoleMenuTurnId(null);
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-lg flex items-center justify-between hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                    style={{
                                      color:
                                        turn.role === opt.role
                                          ? "var(--accent)"
                                          : "var(--text-primary)",
                                    }}
                                  >
                                    <span>{opt.label}</span>
                                    {turn.role === opt.role && (
                                      <Check className="w-3 h-3" />
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {turn.collapsed && (
                            <span
                              className="text-xs truncate max-w-[240px] sm:max-w-[380px]"
                              style={{ color: "var(--text-muted)" }}
                            >
                              {stripHtmlToPlainText(turn.contentHtml)}
                            </span>
                          )}

                          {isSplitting && (
                            <button
                              type="button"
                              onClick={() => setSplitTargetTurnId(null)}
                              className="h-6 px-2 rounded-md border text-[11px] font-medium cursor-pointer"
                              style={{
                                backgroundColor: "var(--accent-soft)",
                                borderColor: "var(--accent)",
                                color: "var(--accent)",
                              }}
                            >
                              Cancel split
                            </button>
                          )}
                        </div>

                        {/* Clean 3-Control Hover Strip (Edit/Done + Copy MD + More Menu) */}
                        <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                          {isEditing && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingTurnId(null);
                                setActiveEditor(null);
                              }}
                              className="h-6 px-2 rounded-md text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              style={{
                                backgroundColor: "var(--accent)",
                                color: "var(--accent-fg)",
                              }}
                            >
                              <Check className="w-3 h-3" />
                              <span>Done</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleCopyTurnMarkdown(turn)}
                            title="Copy turn as Markdown"
                            className="h-6 px-2 rounded-md text-[11px] font-medium inline-flex items-center gap-1 hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                            style={{
                              color:
                                copiedTurnId === turn.id
                                  ? "var(--accent)"
                                  : "var(--text-muted)",
                            }}
                          >
                            {copiedTurnId === turn.id ? (
                              <Check className="w-3 h-3" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span className="hidden sm:inline">
                              {copiedTurnId === turn.id ? "Copied" : "Copy"}
                            </span>
                          </button>

                          <div className="relative" data-ai-popover-root>
                            <button
                              type="button"
                              onClick={() =>
                                setOpenMoreTurnId((cur) =>
                                  cur === turn.id ? null : turn.id,
                                )
                              }
                              aria-label="Turn actions"
                              title="More turn actions"
                              className="h-6 w-6 flex items-center justify-center rounded-md hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                              style={{ color: "var(--text-muted)" }}
                            >
                              <MoreHorizontal className="w-3.5 h-3.5" />
                            </button>

                            {openMoreTurnId === turn.id && (
                              <div
                                className="absolute right-0 top-full mt-1 w-48 rounded-xl border p-1 z-30 text-xs space-y-0.5"
                                style={{
                                  backgroundColor: "var(--bg-elevated)",
                                  borderColor: "var(--border-strong)",
                                  boxShadow: "var(--shadow-popover)",
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreTurnId(null);
                                    setEditingTurnId(isEditing ? null : turn.id);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                >
                                  <Pencil className="w-3.5 h-3.5 opacity-75" />
                                  <span>{isEditing ? "Finish editing" : "Edit turn"}</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreTurnId(null);
                                    const snippet = stripHtmlToPlainText(
                                      turn.contentHtml,
                                    ).slice(0, 56);
                                    onSendToNote(
                                      chat,
                                      [turn],
                                      snippet || chat.title || "AI Insight",
                                      buildNoteHtmlFromAiTurns(chat, [turn]),
                                    );
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                >
                                  <FileText
                                    className="w-3.5 h-3.5"
                                    style={{ color: "var(--accent)" }}
                                  />
                                  <span>Send to Note</span>
                                </button>

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreTurnId(null);
                                    setSplitTargetTurnId((cur) =>
                                      cur === turn.id ? null : turn.id,
                                    );
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                >
                                  <Scissors className="w-3.5 h-3.5 opacity-75" />
                                  <span>Split turn blocks</span>
                                </button>

                                {idx < turns.length - 1 && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenMoreTurnId(null);
                                      mergeWithNextTurn(turn.id);
                                    }}
                                    className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                  >
                                    <Merge className="w-3.5 h-3.5 opacity-75" />
                                    <span>Merge with next</span>
                                  </button>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreTurnId(null);
                                    insertTurnAfter(turn.id, "note");
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                >
                                  <StickyNote className="w-3.5 h-3.5 opacity-75" />
                                  <span>Insert note below</span>
                                </button>

                                <div
                                  className="my-0.5 border-t"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                />

                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => {
                                    setOpenMoreTurnId(null);
                                    moveTurn(turn.id, -1);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer text-left"
                                >
                                  <ArrowUp className="w-3.5 h-3.5 opacity-75" />
                                  <span>Move up</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={idx === turns.length - 1}
                                  onClick={() => {
                                    setOpenMoreTurnId(null);
                                    moveTurn(turn.id, 1);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] disabled:opacity-35 cursor-pointer text-left"
                                >
                                  <ArrowDown className="w-3.5 h-3.5 opacity-75" />
                                  <span>Move down</span>
                                </button>

                                <div
                                  className="my-0.5 border-t"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                />

                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenMoreTurnId(null);
                                    deleteTurn(turn.id);
                                  }}
                                  className="w-full px-2.5 py-1.5 rounded-lg flex items-center gap-2 hover:bg-[var(--bg-surface-hover)] cursor-pointer text-left"
                                  style={{ color: "var(--danger)" }}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>Delete turn</span>
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {!turn.collapsed && (
                        <div className="space-y-3">
                          {/* Collapsible Thinking Block (Read/Import Only) */}
                          {turn.thinkingText && (
                            <div
                              className="rounded-xl border overflow-hidden"
                              style={{
                                backgroundColor: "var(--bg-surface-subtle)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedThinkingIds((prev) => ({
                                    ...prev,
                                    [turn.id]: !prev[turn.id],
                                  }))
                                }
                                className="w-full px-3 py-1.5 flex items-center justify-between text-[11.5px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Brain className="w-3.5 h-3.5 opacity-75" />
                                  <span>Model Reasoning / Thinking</span>
                                </span>
                                {expandedThinkingIds[turn.id] ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {expandedThinkingIds[turn.id] && (
                                <pre
                                  className="px-3 pb-3 pt-2 border-t text-xs whitespace-pre-wrap leading-relaxed font-mono opacity-90"
                                  style={{
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-secondary)",
                                  }}
                                >
                                  {turn.thinkingText}
                                </pre>
                              )}
                            </div>
                          )}

                          {/* Visual 1-Click Split Mode OR Click-to-Edit OR Editorial Reader */}
                          {isSplitting ? (
                            <div className="space-y-1">
                              {splitBlocks.length < 2 ? (
                                <div
                                  className="rounded-lg border p-3 text-xs"
                                  style={{
                                    borderColor: "var(--border-subtle)",
                                    color: "var(--text-muted)",
                                  }}
                                >
                                  Add another paragraph or line break inside this turn before splitting.
                                </div>
                              ) : (
                                splitBlocks.map((blkHtml, bIdx) => (
                                  <React.Fragment key={bIdx}>
                                    <div
                                      className="kanso-rich-content kanso-ai-prose rounded-lg border px-3 py-2"
                                      style={{
                                        borderColor: "var(--border-subtle)",
                                        backgroundColor: "var(--bg-canvas)",
                                      }}
                                      dangerouslySetInnerHTML={{ __html: blkHtml }}
                                    />
                                    {bIdx < splitBlocks.length - 1 && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          confirmSplitTurnAt(turn.id, bIdx + 1)
                                        }
                                        className="w-full py-1 flex items-center justify-center gap-1.5 text-[11px] font-medium rounded-md border border-dashed hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer transition-colors"
                                        style={{
                                          borderColor: "var(--border-strong)",
                                          color: "var(--accent)",
                                        }}
                                      >
                                        <Scissors className="w-3 h-3" />
                                        <span>Split here</span>
                                      </button>
                                    )}
                                  </React.Fragment>
                                ))
                              )}
                            </div>
                          ) : isEditing ? (
                            <div
                              className="kanso-ai-prose"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <TiptapEditor
                                docId={`${chat.id}:${turn.id}`}
                                content={turn.contentHtml}
                                variant="borderless"
                                hideBorderlessToolbar
                                minHeight={72}
                                allNotes={allNotes}
                                onOpenNote={(noteId) => onJumpToNote?.(noteId)}
                                onEditorReady={(ed) => {
                                  setActiveEditor(ed);
                                  window.setTimeout(() => ed?.commands.focus(), 10);
                                }}
                                onAnnotateSelection={({ quoteText, applyMark }) =>
                                  createMarginAnnotation(
                                    turn.id,
                                    quoteText,
                                    "amber",
                                    applyMark,
                                  )
                                }
                                onChange={(html) =>
                                  updateTurn(turn.id, { contentHtml: html })
                                }
                              />
                            </div>
                          ) : (
                            <div>
                              <div className={showPromptFade ? "kanso-prompt-fade" : ""}>
                                <AiTurnRenderer
                                  turnId={turn.id}
                                  html={turn.contentHtml}
                                  activeAnnotationId={activeAnnotationId}
                                  annotations={turnAnns}
                                  onSelectAnnotation={(aid) =>
                                    setActiveAnnotationId(aid)
                                  }
                                  onUpdateAnnotation={updateAnnotation}
                                  onDeleteAnnotation={deleteAnnotation}
                                  onOpenHighlightsInspector={() => {
                                    onInspectorTabChange("highlights");
                                    if (
                                      typeof window !== "undefined" &&
                                      window.innerWidth < 1024
                                    ) {
                                      setMobileInspectorOpen(true);
                                    } else if (!inspectorOpenDesktop) {
                                      onToggleInspectorDesktop();
                                    }
                                  }}
                                  onOpenNote={(noteId) => onJumpToNote?.(noteId)}
                                  onAnnotateQuote={(quoteText, color) =>
                                    createMarginAnnotation(
                                      turn.id,
                                      quoteText,
                                      color,
                                    )
                                  }
                                  onRequestEdit={() => setEditingTurnId(turn.id)}
                                />
                              </div>

                              {longPrompt && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setExpandedPromptIds((prev) => ({
                                      ...prev,
                                      [turn.id]: !prev[turn.id],
                                    }));
                                  }}
                                  className="mt-1.5 text-[11px] font-medium hover:underline cursor-pointer"
                                  style={{ color: "var(--accent)" }}
                                >
                                  {isPromptExpanded
                                    ? "Collapse prompt"
                                    : "Show full prompt"}
                                </button>
                              )}
                            </div>
                          )}

                          {/* Collapsible Sources & Citations (Read/Import Only) */}
                          {turn.sources && turn.sources.length > 0 && (
                            <div
                              className="rounded-xl border overflow-hidden"
                              style={{
                                backgroundColor: "var(--bg-surface)",
                                borderColor: "var(--border-subtle)",
                              }}
                            >
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSourcesIds((prev) => ({
                                    ...prev,
                                    [turn.id]: !prev[turn.id],
                                  }))
                                }
                                className="w-full px-3 py-1.5 flex items-center justify-between text-[11.5px] font-medium hover:bg-[var(--bg-surface-hover)] cursor-pointer"
                                style={{ color: "var(--text-secondary)" }}
                              >
                                <span className="inline-flex items-center gap-1.5">
                                  <Link2 className="w-3.5 h-3.5 opacity-75" />
                                  <span>
                                    Sources & Citations ({turn.sources.length})
                                  </span>
                                </span>
                                {expandedSourcesIds[turn.id] ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                              </button>
                              {expandedSourcesIds[turn.id] && (
                                <div
                                  className="px-3 pb-2.5 pt-1.5 border-t space-y-1 text-xs"
                                  style={{ borderColor: "var(--border-subtle)" }}
                                >
                                  {turn.sources.map((src, sIdx) => (
                                    <div
                                      key={src.id || sIdx}
                                      className="flex items-center gap-2 min-w-0"
                                    >
                                      <span
                                        className="font-mono text-[10px] shrink-0"
                                        style={{ color: "var(--text-muted)" }}
                                      >
                                        [{sIdx + 1}]
                                      </span>
                                      {src.url ? (
                                        <a
                                          href={src.url}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          className="truncate hover:underline"
                                          style={{ color: "var(--accent)" }}
                                        >
                                          {src.title}
                                        </a>
                                      ) : (
                                        <span className="truncate">{src.title}</span>
                                      )}
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Quiet Inline Highlight Summary Badges on the Turn */}
                          {turnAnns.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5 text-[11px]">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setActiveAnnotationId(turnAnns[0].id);
                                  onInspectorTabChange("highlights");
                                  if (
                                    typeof window !== "undefined" &&
                                    window.innerWidth < 1024
                                  ) {
                                    setMobileInspectorOpen(true);
                                  } else if (!inspectorOpenDesktop) {
                                    onToggleInspectorDesktop();
                                  }
                                }}
                                className="inline-flex items-center gap-1 hover:underline cursor-pointer"
                                style={{ color: "var(--text-muted)" }}
                              >
                                <Highlighter
                                  className="w-3 h-3"
                                  style={{ color: "var(--accent)" }}
                                />
                                <span className="font-mono tabular-nums">
                                  {turnAnns.length}{" "}
                                  {turnAnns.length === 1
                                    ? "highlight"
                                    : "highlights"}
                                </span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Compact Floating Right Outline when Inspector Drawer is closed */}
            {!inspectorOpenDesktop && turns.length > 0 && (
              <DesktopAiVaultOutline
                items={outlineItems}
                activeItemId={activeOutlineId}
                isScrolledDown={isScrolledDown}
                connOpenDesktop={false}
                preferredMode={outlineMode}
                onTogglePreferredMode={onToggleOutlineMode}
                onJumpToItem={jumpToOutlineItem}
                onJumpToTop={jumpToTop}
              />
            )}
          </div>
        </div>

        {/* Tiptap Floating Formatting Toolbar when Editing */}
        {editingTurnId && activeEditor && (
          <div ref={toolbarContainerRef} onClick={(e) => e.stopPropagation()}>
            <TiptapThumbToolbar
              editor={activeEditor}
              onDone={() => {
                setEditingTurnId(null);
                setActiveEditor(null);
              }}
            />
          </div>
        )}

        {/* Docked Bottom Quick-Append Composer (Hidden while editing an inline turn) */}
        {!editingTurnId && (
          <div
            className="shrink-0 border-t px-3 sm:px-6 lg:px-10 py-2.5"
            style={{
              backgroundColor: "var(--bg-surface)",
              borderColor: "var(--border-subtle)",
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className={`mx-auto w-full rounded-xl border px-3 py-2 space-y-2 transition-colors ${
                readerWidth === "wide" ? "max-w-[1000px]" : "max-w-[740px]"
              }`}
              style={{
                backgroundColor: "var(--bg-canvas)",
                borderColor: "var(--border-subtle)",
              }}
            >
              <div className="flex items-end gap-2">
                <div
                  className="inline-flex items-center p-0.5 rounded-lg border shrink-0 self-center"
                  style={{
                    backgroundColor: "var(--bg-surface-subtle)",
                    borderColor: "var(--border-subtle)",
                  }}
                >
                  {(
                    [
                      { role: "user", label: "You" },
                      { role: "assistant", label: "AI" },
                      { role: "note", label: "Note" },
                    ] as Array<{ role: AiTurnRole; label: string }>
                  ).map((opt) => (
                    <button
                      key={opt.role}
                      type="button"
                      onClick={() => setComposerRole(opt.role)}
                      className="px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor:
                          composerRole === opt.role
                            ? "var(--bg-surface)"
                            : "transparent",
                        color:
                          composerRole === opt.role
                            ? "var(--accent)"
                            : "var(--text-muted)",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <textarea
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                      e.preventDefault();
                      handleSubmitComposer(composerLooksMultiTurn);
                    }
                  }}
                  rows={1}
                  placeholder={`Append ${
                    composerRole === "user"
                      ? "prompt"
                      : composerRole === "assistant"
                        ? "AI reply"
                        : "personal note"
                  } (Markdown supported · Cmd+Enter to add)...`}
                  className="flex-1 min-w-0 bg-transparent text-xs leading-relaxed outline-none resize-none max-h-36 py-1"
                />

                {composerLooksMultiTurn && (
                  <button
                    type="button"
                    onClick={() => handleSubmitComposer(true)}
                    className="h-7 px-2.5 rounded-lg border text-[11px] font-medium inline-flex items-center gap-1 hover:border-[var(--accent)] cursor-pointer shrink-0 whitespace-nowrap"
                    style={{
                      backgroundColor: "var(--accent-soft)",
                      borderColor: "var(--accent)",
                      color: "var(--accent)",
                    }}
                    title="Detected multi-turn headings or dividers — parse & append multiple turns"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>Auto-parse</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!composerText.trim()}
                  onClick={() => handleSubmitComposer(false)}
                  title="Append turn (Cmd/Ctrl+Enter)"
                  aria-label="Append turn"
                  className="h-7 px-2.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer shrink-0 whitespace-nowrap"
                  style={{
                    backgroundColor: "var(--accent)",
                    color: "var(--accent-fg)",
                  }}
                >
                  <Send className="w-3 h-3" />
                  <span className="hidden sm:inline">Add</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Unified Right Inspector (Outline | Highlights | Links) */}
      <AiVaultInspector
        isOpenDesktop={inspectorOpenDesktop}
        isOpenMobile={mobileInspectorOpen}
        activeTab={inspectorTab}
        onTabChange={onInspectorTabChange}
        onCloseDesktop={onToggleInspectorDesktop}
        onCloseMobile={() => setMobileInspectorOpen(false)}
        outlineItems={outlineItems}
        activeOutlineId={activeOutlineId}
        onJumpToOutlineItem={jumpToOutlineItem}
        turns={turns}
        annotations={annotations}
        activeAnnotationId={activeAnnotationId}
        onFocusAnnotation={(ann) => {
          setActiveAnnotationId(ann.id);
          scrollContainerRef.current
            ?.querySelector<HTMLElement>(`[data-ai-turn-id="${ann.turnId}"]`)
            ?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
        onUpdateAnnotation={updateAnnotation}
        onDeleteAnnotation={deleteAnnotation}
        onSendHighlightsToNote={handleSendHighlightsToNote}
        chat={chat}
        allNotes={allNotes}
        allBooks={allBooks}
        connMode={connMode}
        onConnModeChange={onConnModeChange}
        onToggleNoteLink={onToggleNoteLink}
        onToggleBookLink={onToggleBookLink}
        onJumpToNote={onJumpToNote}
        onJumpToBookLocation={onJumpToBookLocation}
      />
    </div>
  );
};
