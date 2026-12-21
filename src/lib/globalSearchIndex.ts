import {
  AUTOFOCUS_TYPE_META,
  getAutofocusEntryType,
} from "./autofocusUtils";
import {
  getEffectiveContactBio,
  getEffectiveEntryContent,
  getEffectiveListItemContent,
} from "./bodyStore";
import type { DomainJumpPayload } from "./crossViewBacklinks";
import { isReferenceList, resolveListSpace, resolveSpaceOrListIcon } from "./listSpaceUtils";
import { buildListTreeIndex, getListAncestors } from "./listTree";
import { getNotebookAncestorChain } from "./noteGraphUtils";
import { resolveNoteSpace, resolveSpaceOrNotebookIcon } from "./noteSpaceUtils";
import {
  extractParagraphsFromHtml,
  findMatchingNoteSnippets,
  type MatchingSnippetItem,
  type QuickSwitcherSearchHighlight,
} from "./quickSwitcherUtils";
import { KANSO_VIEW_REGISTRY, VIEW_META_MAP } from "./viewNavigation";
import type {
  AiChatBodyRecord,
  AiVaultJumpRequest,
  BookJumpRequest,
  ContactBodyRecord,
  KansoWorkspace,
  ListItemBodyRecord,
  ListItemJumpRequest,
  ListItemStatus,
  NoteBodyRecord,
  NoteJumpRequest,
  ViewId,
} from "../types";
import {
  formatCompactDayHeading,
  getCleanTitle,
  getEntryDayKey,
  getTodayKey,
  isVisibleOnTimeline,
  stripHtmlToText,
} from "../utils/date";

export type GlobalSearchScope =
  | "all"
  | "notes"
  | "lists"
  | "activity"
  | "knowledge"
  | "life"
  | "media"
  | "views";

export interface GlobalSearchScopeOption {
  id: GlobalSearchScope;
  label: string;
  views?: ViewId[];
}

export const GLOBAL_SEARCH_SCOPES: GlobalSearchScopeOption[] = [
  { id: "all", label: "All" },
  { id: "notes", label: "Notes", views: ["notes"] },
  { id: "lists", label: "Lists", views: ["lists"] },
  {
    id: "activity",
    label: "Tasks & Log",
    views: ["focus", "timeline", "events", "habits", "achievements", "level-up"],
  },
  {
    id: "knowledge",
    label: "Library & AI",
    views: ["library", "ai-vault", "languages"],
  },
  {
    id: "life",
    label: "Life & Work",
    views: ["contacts", "finance", "dossier"],
  },
  { id: "media", label: "Media", views: ["streamer", "audio"] },
  { id: "views", label: "Views" },
];

export type GlobalSearchAction =
  | { kind: "view"; viewId: ViewId }
  | {
      kind: "note_item";
      payload: Omit<NoteJumpRequest, "nonce">;
    }
  | {
      kind: "list_item";
      payload: Omit<ListItemJumpRequest, "nonce">;
    }
  | {
      kind: "book";
      payload: Omit<BookJumpRequest, "nonce">;
    }
  | {
      kind: "ai_chat";
      payload: Omit<AiVaultJumpRequest, "nonce">;
    }
  | {
      kind: "domain";
      payload: DomainJumpPayload;
    };

export type GlobalSearchResultKind =
  | "view"
  | "note"
  | "note_scope"
  | "list_item"
  | "list_scope"
  | "task"
  | "log"
  | "timeblock"
  | "scratchpad"
  | "focus_tab"
  | "event"
  | "habit"
  | "achievement"
  | "ai_chat"
  | "ai_folder"
  | "book"
  | "highlight"
  | "bookmark"
  | "library_folder"
  | "dossier_bio"
  | "dossier_resume"
  | "contact"
  | "contact_circle"
  | "finance_tx"
  | "finance_sub"
  | "finance_account"
  | "language_item"
  | "language_deck"
  | "language_profile"
  | "stream"
  | "stream_folder"
  | "stream_preset"
  | "audio_track"
  | "audio_playlist"
  | "audio_preset"
  | "level_up_resource"
  | "level_up_skill";

export interface GlobalSearchResultItem {
  id: string;
  kind: GlobalSearchResultKind;
  viewId: ViewId;
  domainLabel: string;
  title: string;
  subtitle?: string;
  snippet?: string;
  matchingSnippets?: MatchingSnippetItem[];
  dynamicIcon?: string;
  accentColor?: string;
  supportsNewTab?: boolean;
  updatedAtMs: number;
  score: number;
  action: GlobalSearchAction;
}

const RECENT_SEARCHES_KEY = "kanso_global_recent_searches_v1";
const MAX_RECENT_SEARCHES = 8;

export function loadRecentGlobalSearches(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s): s is string => typeof s === "string" && s.trim().length > 0)
      .slice(0, MAX_RECENT_SEARCHES);
  } catch {
    return [];
  }
}

export function saveRecentGlobalSearch(query: string): string[] {
  const clean = query.trim();
  if (!clean) return loadRecentGlobalSearches();
  const prev = loadRecentGlobalSearches();
  const next = [
    clean,
    ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
  ].slice(0, MAX_RECENT_SEARCHES);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function removeRecentGlobalSearch(query: string): string[] {
  const prev = loadRecentGlobalSearches();
  const next = prev.filter((item) => item !== query);
  try {
    localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export function clearRecentGlobalSearches(): string[] {
  try {
    localStorage.removeItem(RECENT_SEARCHES_KEY);
  } catch {
    // Ignore storage errors
  }
  return [];
}

const LIST_STATUS_LABELS: Record<ListItemStatus, string> = {
  inbox: "Inbox",
  processing: "In Progress",
  done: "Done",
  evergreen: "Evergreen",
  "maybe-later": "Maybe Later",
  dropped: "Dropped",
};

const LIST_STATUS_ORDER: ListItemStatus[] = [
  "inbox",
  "processing",
  "done",
  "evergreen",
  "maybe-later",
  "dropped",
];

function parseIsoMs(iso?: string | number | null): number {
  if (typeof iso === "number") return Number.isFinite(iso) ? iso : 0;
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function makeSnippet(text: string, normalizedQuery: string, maxLen = 150): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "";
  if (!normalizedQuery) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
  }
  const idx = clean.toLowerCase().indexOf(normalizedQuery);
  if (idx === -1) {
    return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
  }
  const start = Math.max(0, idx - 42);
  const end = Math.min(clean.length, idx + normalizedQuery.length + 88);
  return `${start > 0 ? "…" : ""}${clean.slice(start, end).trim()}${
    end < clean.length ? "…" : ""
  }`;
}

function matchesAny(
  fields: Array<string | undefined | null>,
  normalizedQuery: string,
): boolean {
  for (const field of fields) {
    if (field && field.toLowerCase().includes(normalizedQuery)) {
      return true;
    }
  }
  return false;
}

function scoreFieldMatches(
  normalizedQuery: string,
  title: string,
  secondary: Array<string | undefined | null> = [],
  bodyMatch = false,
  pinnedBonus = 0,
): number {
  const tLower = title.trim().toLowerCase();
  let score = 0;
  if (tLower === normalizedQuery) score += 160;
  else if (tLower.startsWith(normalizedQuery)) score += 130;
  else if (tLower.includes(normalizedQuery)) score += 105;

  for (let i = 0; i < secondary.length; i++) {
    const val = secondary[i];
    if (val && val.toLowerCase().includes(normalizedQuery)) {
      score += i === 0 ? 45 : 25;
      break;
    }
  }
  if (bodyMatch) score += 40;
  if (score > 0) score += pinnedBonus;
  return score;
}

function isViewInScope(viewId: ViewId, scope: GlobalSearchScope): boolean {
  if (scope === "all") return true;
  if (scope === "views") return false;
  const option = GLOBAL_SEARCH_SCOPES.find((s) => s.id === scope);
  return option?.views ? option.views.includes(viewId) : false;
}

export function buildNoteQuickSearchHighlight(
  rawQuery: string,
  snippet?: MatchingSnippetItem,
): QuickSwitcherSearchHighlight | undefined {
  const clean = rawQuery.trim();
  if (!clean) return undefined;
  return {
    query: clean,
    targetMatchIndex: snippet ? snippet.matchIndex : 0,
    targetSnippetText: snippet?.text,
    targetSnippetOrdinal: snippet?.snippetOrdinal ?? 0,
  };
}

export function buildEmptyGlobalSearchState(params: {
  workspace: KansoWorkspace;
  hiddenViewsSet: Set<ViewId>;
  scope: GlobalSearchScope;
}): {
  viewShortcuts: GlobalSearchResultItem[];
  recentItems: GlobalSearchResultItem[];
} {
  const { workspace, hiddenViewsSet, scope } = params;
  const logCreatedOnly = workspace.settings.logTimestampMode === "created-only";

  const viewShortcuts: GlobalSearchResultItem[] = KANSO_VIEW_REGISTRY.filter(
    (v) =>
      !hiddenViewsSet.has(v.id) &&
      (scope === "all" || scope === "views" || isViewInScope(v.id, scope)),
  ).map((v) => ({
    id: `view:${v.id}`,
    kind: "view",
    viewId: v.id,
    domainLabel: "View",
    title: v.label,
    subtitle: v.description,
    updatedAtMs: 0,
    score: 100,
    action: { kind: "view", viewId: v.id },
  }));

  if (scope === "views") {
    return { viewShortcuts, recentItems: [] };
  }

  const recentPool: GlobalSearchResultItem[] = [];

  // Recent notes
  if (!hiddenViewsSet.has("notes") && isViewInScope("notes", scope)) {
    const notebookMap = new Map(
      (workspace.noteNotebooks ?? []).map((nb) => [nb.id, nb]),
    );
    const notes = workspace.entries
      .filter((e) => e.type === "note" && !e.archived && e.noteStatus !== "archived")
      .sort(
        (a, b) =>
          parseIsoMs(b.updatedAt || b.createdAt) -
          parseIsoMs(a.updatedAt || a.createdAt),
      )
      .slice(0, 6);
    for (const note of notes) {
      const nb = note.notebookId ? notebookMap.get(note.notebookId) : null;
      recentPool.push({
        id: `recent:note:${note.id}`,
        kind: "note",
        viewId: "notes",
        domainLabel: "Note",
        title: note.title || "Untitled Note",
        subtitle: nb ? nb.name : isVisibleOnTimeline(note) ? "Timeline" : "Notes",
        dynamicIcon: note.icon,
        supportsNewTab: true,
        updatedAtMs: parseIsoMs(note.updatedAt || note.createdAt),
        score: 0,
        action: {
          kind: "note_item",
          payload: { noteId: note.id },
        },
      });
    }
  }

  // Recent list items
  if (!hiddenViewsSet.has("lists") && isViewInScope("lists", scope)) {
    const treeIndex = buildListTreeIndex(workspace.lists);
    const items = [...workspace.listItems]
      .sort(
        (a, b) =>
          parseIsoMs(b.updatedAt || b.createdAt) -
          parseIsoMs(a.updatedAt || a.createdAt),
      )
      .slice(0, 6);
    for (const it of items) {
      const list = treeIndex.byId.get(it.listId);
      const isRef = isReferenceList(list);
      recentPool.push({
        id: `recent:li:${it.id}`,
        kind: "list_item",
        viewId: "lists",
        domainLabel: "List",
        title: it.title || "Untitled Item",
        subtitle: isRef
          ? list?.title || "Lists"
          : `${list?.title || "Lists"} · ${LIST_STATUS_LABELS[it.status] || it.status}`,
        accentColor: list?.color,
        supportsNewTab: true,
        updatedAtMs: parseIsoMs(it.updatedAt || it.createdAt),
        score: 0,
        action: {
          kind: "list_item",
          payload: { listItemId: it.id, revealInList: true },
        },
      });
    }
  }

  // Recent tasks, events, logs
  const activityEntries = workspace.entries
    .filter((e) => e.type !== "note" && !e.archived)
    .sort(
      (a, b) =>
        parseIsoMs(b.updatedAt || b.completedAt || b.scheduledAt || b.createdAt) -
        parseIsoMs(a.updatedAt || a.completedAt || a.scheduledAt || a.createdAt),
    )
    .slice(0, 12);

  for (const entry of activityEntries) {
    let targetView: ViewId = "timeline";
    let kind: GlobalSearchResultKind = "log";
    let domainLabel = "Timeline";

    const isAutofocusEntry = entry.source === "autofocus";
    const isFocusTask =
      !entry.completed &&
      (entry.focusBucket === "anchor" ||
        entry.focusBucket === "x-active" ||
        entry.source === "focus-anchor" ||
        entry.source === "focus-active" ||
        entry.source === "custom-tab" ||
        isAutofocusEntry);

    if (entry.isAchievement) {
      targetView = "achievements";
      kind = "achievement";
      domainLabel = "Achievement";
    } else if (entry.type === "event") {
      targetView = "events";
      kind = "event";
      domainLabel = "Event";
    } else if (isFocusTask) {
      targetView = "focus";
      kind = "task";
      domainLabel = isAutofocusEntry
        ? `Autofocus ${AUTOFOCUS_TYPE_META[getAutofocusEntryType(entry)].label}`
        : "Focus";
    } else if (isAutofocusEntry && !isVisibleOnTimeline(entry)) {
      targetView = "focus";
      kind = "task";
      domainLabel = `Autofocus ${AUTOFOCUS_TYPE_META[getAutofocusEntryType(entry)].label}`;
    } else if (entry.type === "task") {
      targetView = "timeline";
      kind = "task";
      domainLabel =
        isAutofocusEntry && entry.autofocusResolution === "reentered"
          ? "Autofocus Log"
          : "Task";
    } else if (entry.type === "timeblock") {
      targetView = "timeline";
      kind = "timeblock";
      domainLabel = "Timeblock";
    }

    if (hiddenViewsSet.has(targetView) || !isViewInScope(targetView, scope)) {
      continue;
    }

    const dayKey = getEntryDayKey(entry, { logCreatedOnly });
    recentPool.push({
      id: `recent:entry:${entry.id}`,
      kind,
      viewId: targetView,
      domainLabel,
      title: getCleanTitle(entry) || `Untitled ${domainLabel}`,
      subtitle: formatCompactDayHeading(dayKey),
      updatedAtMs: parseIsoMs(
        entry.updatedAt || entry.completedAt || entry.scheduledAt || entry.createdAt,
      ),
      score: 0,
      action: {
        kind: "domain",
        payload: {
          sourceKind:
            kind === "achievement"
              ? "achievement"
              : kind === "event"
                ? "event"
                : kind === "task"
                  ? "task"
                  : "log",
          sourceId: entry.id,
          viewId: targetView,
          tabId: entry.tabId ?? null,
          dateKey: dayKey,
          highlightOnly: true,
        },
      },
    });
  }

  // Recent books
  if (!hiddenViewsSet.has("library") && isViewInScope("library", scope)) {
    const books = [...workspace.books]
      .sort((a, b) => (b.lastReadAt || b.addedAt) - (a.lastReadAt || a.addedAt))
      .slice(0, 4);
    for (const book of books) {
      recentPool.push({
        id: `recent:book:${book.id}`,
        kind: "book",
        viewId: "library",
        domainLabel: "Library",
        title: book.title || "Untitled Book",
        subtitle: book.author
          ? `${book.author} · ${Math.round(book.progress || 0)}%`
          : `${Math.round(book.progress || 0)}%`,
        updatedAtMs: book.lastReadAt || book.addedAt || 0,
        score: 0,
        action: {
          kind: "book",
          payload: {
            bookId: book.id,
            unitIndex: book.currentLocation?.unitIndex ?? 0,
            scrollRatio: book.currentLocation?.scrollRatio ?? 0,
          },
        },
      });
    }
  }

  // Recent AI chats
  if (!hiddenViewsSet.has("ai-vault") && isViewInScope("ai-vault", scope)) {
    const chats = [...(workspace.aiChats ?? [])]
      .sort(
        (a, b) =>
          parseIsoMs(b.updatedAt || b.createdAt) -
          parseIsoMs(a.updatedAt || a.createdAt),
      )
      .slice(0, 4);
    for (const chat of chats) {
      recentPool.push({
        id: `recent:ai:${chat.id}`,
        kind: "ai_chat",
        viewId: "ai-vault",
        domainLabel: "AI Vault",
        title: chat.title || "Untitled Chat",
        subtitle: [chat.platform, chat.topic].filter(Boolean).join(" · "),
        updatedAtMs: parseIsoMs(chat.updatedAt || chat.createdAt),
        score: 0,
        action: {
          kind: "ai_chat",
          payload: { chatId: chat.id },
        },
      });
    }
  }

  // Recent Contacts
  if (!hiddenViewsSet.has("contacts") && isViewInScope("contacts", scope)) {
    const contacts = [...(workspace.contacts ?? [])]
      .filter((c) => !c.archived)
      .sort(
        (a, b) =>
          parseIsoMs(b.updatedAt || b.createdAt) -
          parseIsoMs(a.updatedAt || a.createdAt),
      )
      .slice(0, 4);
    for (const contact of contacts) {
      const name =
        `${contact.firstName || ""} ${contact.lastName || ""}`.trim() ||
        contact.nickname ||
        "Unnamed Contact";
      recentPool.push({
        id: `recent:contact:${contact.id}`,
        kind: "contact",
        viewId: "contacts",
        domainLabel: "Contacts",
        title: name,
        subtitle: contact.company || contact.jobTitle || undefined,
        updatedAtMs: parseIsoMs(contact.updatedAt || contact.createdAt),
        score: 0,
        action: {
          kind: "domain",
          payload: {
            sourceKind: "contact",
            sourceId: contact.id,
            viewId: "contacts",
          },
        },
      });
    }
  }

  const recentItems = recentPool
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, 12);

  return { viewShortcuts, recentItems };
}

export function buildGlobalSearchResults(params: {
  workspace: KansoWorkspace;
  hiddenViewsSet: Set<ViewId>;
  scope: GlobalSearchScope;
  query: string;
  noteBodiesMap: Map<string, NoteBodyRecord>;
  listItemBodiesMap: Map<string, ListItemBodyRecord>;
  contactBodiesMap: Map<string, ContactBodyRecord>;
  aiChatBodiesMap: Map<string, AiChatBodyRecord>;
}): GlobalSearchResultItem[] {
  const {
    workspace,
    hiddenViewsSet,
    scope,
    query,
    noteBodiesMap,
    listItemBodiesMap,
    contactBodiesMap,
    aiChatBodiesMap,
  } = params;

  const rawQuery = query.trim();
  const normalizedQuery = rawQuery.toLowerCase();
  if (!normalizedQuery) return [];

  const results: GlobalSearchResultItem[] = [];
  const logCreatedOnly = workspace.settings.logTimestampMode === "created-only";

  // 1. Views
  if (scope === "all" || scope === "views") {
    for (const v of KANSO_VIEW_REGISTRY) {
      if (hiddenViewsSet.has(v.id)) continue;
      const score = scoreFieldMatches(normalizedQuery, v.label, [v.description]);
      if (score > 0) {
        results.push({
          id: `view:${v.id}`,
          kind: "view",
          viewId: v.id,
          domainLabel: "View",
          title: v.label,
          subtitle: v.description,
          updatedAtMs: 0,
          score: score + 25,
          action: { kind: "view", viewId: v.id },
        });
      }
    }
  }

  if (scope === "views") {
    return results.sort((a, b) => b.score - a.score).slice(0, 30);
  }

  // 2. Notes View (Notes, Spaces, Notebooks, Smart Scopes — reuses NotesQuickSwitcher logic)
  if (!hiddenViewsSet.has("notes") && isViewInScope("notes", scope)) {
    const allNotes = workspace.entries.filter((e) => e.type === "note");
    const notebooks = workspace.noteNotebooks ?? [];
    const spaces = workspace.noteSpaces ?? [];
    const notebookMap = new Map(notebooks.map((nb) => [nb.id, nb]));
    const noteMap = new Map(allNotes.map((n) => [n.id, n]));

    const timelineNotesCount = allNotes.filter((n) =>
      isVisibleOnTimeline(n),
    ).length;
    const archivedCount = allNotes.filter(
      (n) => Boolean(n.archived) || n.noteStatus === "archived",
    ).length;
    const nonTimelineCount = Math.max(0, allNotes.length - timelineNotesCount);
    const bookNotesCount = allNotes.filter((n) => Boolean(n.bookLink)).length;
    const listNotesCount = allNotes.filter(
      (n) => (n.listItemLinks?.length || 0) > 0,
    ).length;
    const unfiledCount = allNotes.filter(
      (n) =>
        !n.notebookId &&
        !n.parentId &&
        !n.archived &&
        n.noteStatus !== "archived" &&
        n.syncToTimeline === false,
    ).length;

    const smartNoteScopes: Array<{
      id: string;
      title: string;
      subtitle: string;
      scopePayload: NonNullable<NoteJumpRequest["scope"]>;
    }> = [
      {
        id: "all",
        title: "All Notes",
        subtitle: `${nonTimelineCount} notes`,
        scopePayload: { kind: "all" },
      },
      {
        id: "notebooks",
        title: "Notebooks",
        subtitle: `${notebooks.length} notebooks`,
        scopePayload: { kind: "notebooks" },
      },
      {
        id: "timeline",
        title: "Timeline Notes",
        subtitle: `${timelineNotesCount} notes`,
        scopePayload: { kind: "timeline" },
      },
      {
        id: "book_notes",
        title: "Book Notes",
        subtitle: `${bookNotesCount} notes`,
        scopePayload: { kind: "book_notes" },
      },
      {
        id: "list_notes",
        title: "From Lists",
        subtitle: `${listNotesCount} notes`,
        scopePayload: { kind: "list_notes" },
      },
      {
        id: "unfiled",
        title: "Unfiled Notes",
        subtitle: `${unfiledCount} notes`,
        scopePayload: { kind: "unfiled" },
      },
      {
        id: "archive",
        title: "Archived Notes",
        subtitle: `${archivedCount} archived`,
        scopePayload: { kind: "archive" },
      },
    ];

    for (const smart of smartNoteScopes) {
      const score = scoreFieldMatches(normalizedQuery, smart.title, [smart.subtitle]);
      if (score > 0) {
        results.push({
          id: `note-smart:${smart.id}`,
          kind: "note_scope",
          viewId: "notes",
          domainLabel: "Notes",
          title: smart.title,
          subtitle: smart.subtitle,
          supportsNewTab: true,
          updatedAtMs: 0,
          score: score - 15,
          action: {
            kind: "note_item",
            payload: { scope: smart.scopePayload },
          },
        });
      }
    }

    for (const sp of spaces) {
      const resolved = resolveNoteSpace({
        space: sp,
        notebooks,
        notebookMap,
        allNotes,
      });
      const sub = `Space · ${resolved.allMatchedNotes.length} ${
        resolved.allMatchedNotes.length === 1 ? "page" : "pages"
      }`;
      const score = scoreFieldMatches(normalizedQuery, sp.name, [
        sp.description,
        sub,
      ]);
      if (score > 0) {
        results.push({
          id: `note-space:${sp.id}`,
          kind: "note_scope",
          viewId: "notes",
          domainLabel: "Note Space",
          title: sp.name,
          subtitle: sub,
          dynamicIcon: resolveSpaceOrNotebookIcon(sp.icon, "LayoutGrid"),
          supportsNewTab: true,
          updatedAtMs: parseIsoMs(sp.updatedAt || sp.createdAt),
          score: score + 10,
          action: {
            kind: "note_item",
            payload: { scope: { kind: "space", spaceId: sp.id } },
          },
        });
      }
    }

    for (const nb of notebooks) {
      const ancestors = getNotebookAncestorChain(nb.id, notebookMap);
      const path = ancestors.map((a) => a.name).join(" / ");
      const sub = path ? `Notebook · ${path}` : "Notebook";
      const score = scoreFieldMatches(normalizedQuery, nb.name, [path]);
      if (score > 0) {
        results.push({
          id: `notebook:${nb.id}`,
          kind: "note_scope",
          viewId: "notes",
          domainLabel: "Notebook",
          title: nb.name,
          subtitle: sub,
          dynamicIcon: nb.icon || "BookOpen",
          supportsNewTab: true,
          updatedAtMs: parseIsoMs(nb.updatedAt || nb.createdAt),
          score: score + 5,
          action: {
            kind: "note_item",
            payload: { scope: { kind: "notebook", notebookId: nb.id } },
          },
        });
      }
    }

    for (const note of allNotes) {
      const nb = note.notebookId ? notebookMap.get(note.notebookId) : null;
      const parent = note.parentId ? noteMap.get(note.parentId) : null;
      const parts: string[] = [];
      if (nb) parts.push(nb.name);
      if (parent) parts.push(parent.title || "Untitled Note");
      const locationLabel =
        parts.length > 0
          ? parts.join(" / ")
          : isVisibleOnTimeline(note)
            ? "Timeline"
            : note.archived || note.noteStatus === "archived"
              ? "Archive"
              : "Unfiled";

      const title = note.title || "Untitled Note";
      const titleMatch = title.toLowerCase().includes(normalizedQuery);
      const subtitleMatch = locationLabel.toLowerCase().includes(normalizedQuery);
      const tagMatch = (note.tags || []).some((t) =>
        t.toLowerCase().includes(normalizedQuery),
      );
      const bodyHtml =
        noteBodiesMap.get(note.id)?.content || getEffectiveEntryContent(note);
      const matchingSnippets = findMatchingNoteSnippets(
        bodyHtml,
        normalizedQuery,
        note.contentPreview,
      );

      if (titleMatch || subtitleMatch || tagMatch || matchingSnippets.length > 0) {
        const score =
          scoreFieldMatches(
            normalizedQuery,
            title,
            [(note.tags || []).join(" "), locationLabel],
            matchingSnippets.length > 0,
            note.pinned ? 12 : 0,
          ) + Math.min(matchingSnippets.length, 8);
        results.push({
          id: `note:${note.id}`,
          kind: "note",
          viewId: "notes",
          domainLabel: "Note",
          title,
          subtitle: locationLabel,
          matchingSnippets,
          dynamicIcon: note.icon,
          supportsNewTab: true,
          updatedAtMs: parseIsoMs(note.updatedAt || note.createdAt),
          score,
          action: {
            kind: "note_item",
            payload: { noteId: note.id },
          },
        });
      }
    }
  }

  // 3. Lists View (Spaces, Lists, Smart Scopes, List Items — reuses ListsQuickSwitcher logic)
  if (!hiddenViewsSet.has("lists") && isViewInScope("lists", scope)) {
    const lists = workspace.lists;
    const listItems = workspace.listItems;
    const listSpaces = workspace.listSpaces ?? [];
    const treeIndex = buildListTreeIndex(lists);

    const listCounts = new Map<string, number>();
    const statusCounts: Record<ListItemStatus, number> = {
      inbox: 0,
      processing: 0,
      done: 0,
      evergreen: 0,
      "maybe-later": 0,
      dropped: 0,
    };
    for (const it of listItems) {
      listCounts.set(it.listId, (listCounts.get(it.listId) || 0) + 1);
      if (it.status in statusCounts) {
        statusCounts[it.status] += 1;
      }
    }

    for (const sp of listSpaces) {
      const resolved = resolveListSpace({
        space: sp,
        lists,
        listMap: treeIndex.byId,
        allItems: listItems,
      });
      const sub = `Space · ${resolved.allMatchedItems.length} ${
        resolved.allMatchedItems.length === 1 ? "item" : "items"
      }`;
      const score = scoreFieldMatches(normalizedQuery, sp.name, [
        sp.description,
        sub,
      ]);
      if (score > 0) {
        results.push({
          id: `list-space:${sp.id}`,
          kind: "list_scope",
          viewId: "lists",
          domainLabel: "List Space",
          title: sp.name,
          subtitle: sub,
          dynamicIcon: resolveSpaceOrListIcon(sp.icon, "LayoutGrid"),
          supportsNewTab: true,
          updatedAtMs: parseIsoMs(sp.updatedAt || sp.createdAt),
          score: score + 8,
          action: {
            kind: "list_item",
            payload: { scope: { kind: "space", spaceId: sp.id } },
          },
        });
      }
    }

    for (const list of lists) {
      const ancestors = getListAncestors(list.id, treeIndex.byId);
      const pathLabel =
        ancestors.length > 1
          ? ancestors
              .slice(0, -1)
              .map((a) => a.title)
              .join(" / ")
          : "Top-level list";
      const count = listCounts.get(list.id) || 0;
      const sub = `${pathLabel} · ${count}`;
      const score = scoreFieldMatches(normalizedQuery, list.title, [pathLabel]);
      if (score > 0) {
        results.push({
          id: `list:${list.id}`,
          kind: "list_scope",
          viewId: "lists",
          domainLabel: "List",
          title: list.title,
          subtitle: sub,
          dynamicIcon: list.icon || "ListChecks",
          accentColor: list.color,
          supportsNewTab: true,
          updatedAtMs: parseIsoMs(list.updatedAt || list.createdAt),
          score: score + 5,
          action: {
            kind: "list_item",
            payload: { scope: { kind: "list", listId: list.id } },
          },
        });
      }
    }

    for (const st of LIST_STATUS_ORDER) {
      const title = `All ${LIST_STATUS_LABELS[st]}`;
      const score = scoreFieldMatches(normalizedQuery, title, [
        `${statusCounts[st]} items`,
      ]);
      if (score > 0) {
        results.push({
          id: `list-smart:${st}`,
          kind: "list_scope",
          viewId: "lists",
          domainLabel: "Lists",
          title,
          subtitle: `${statusCounts[st]} items`,
          supportsNewTab: true,
          updatedAtMs: 0,
          score: score - 15,
          action: {
            kind: "list_item",
            payload: { scope: { kind: "smart", status: st } },
          },
        });
      }
    }

    for (const it of listItems) {
      const parentList = treeIndex.byId.get(it.listId);
      const isRef = isReferenceList(parentList);
      const ancestors = getListAncestors(it.listId, treeIndex.byId);
      const pathLabel =
        ancestors.length > 0
          ? ancestors.map((a) => a.title).join(" / ")
          : "Unassigned";
      const statusLabel = LIST_STATUS_LABELS[it.status] || it.status;
      const subtitle = isRef ? pathLabel : `${pathLabel} · ${statusLabel}`;

      const bodyHtml =
        listItemBodiesMap.get(it.id)?.content || getEffectiveListItemContent(it);
      const lines = extractParagraphsFromHtml(bodyHtml, it.contentPreview);
      const matchedSnippet = lines.find((line) =>
        line.toLowerCase().includes(normalizedQuery),
      );

      const tagsStr = (it.tags || []).join(" ");
      const bodyHit = Boolean(matchedSnippet);
      const score = scoreFieldMatches(
        normalizedQuery,
        it.title || "Untitled Item",
        [it.subtitle, tagsStr, it.url, pathLabel, it.proofTakeaway],
        bodyHit,
      );
      if (score > 0) {
        results.push({
          id: `list-item:${it.id}`,
          kind: "list_item",
          viewId: "lists",
          domainLabel: "List Item",
          title: it.title.trim() || "Untitled Item",
          subtitle,
          snippet: matchedSnippet || (it.subtitle ? makeSnippet(it.subtitle, normalizedQuery) : undefined),
          accentColor: parentList?.color,
          supportsNewTab: true,
          updatedAtMs: parseIsoMs(it.updatedAt || it.createdAt),
          score,
          action: {
            kind: "list_item",
            payload: { listItemId: it.id, revealInList: true },
          },
        });
      }
    }
  }

  // 4. Activity Views: Focus, Timeline, Events, Achievements, Habits
  const listTitleById = new Map(
    workspace.lists.map((l) => [l.id, l.title || "List"]),
  );
  for (const entry of workspace.entries) {
    if (entry.type === "note" || entry.archived) continue;
    const isAutofocusEntry = entry.source === "autofocus";
    const isFocusTask =
      !entry.completed &&
      (entry.focusBucket === "anchor" ||
        entry.focusBucket === "x-active" ||
        entry.source === "focus-anchor" ||
        entry.source === "focus-active" ||
        entry.source === "custom-tab" ||
        isAutofocusEntry);

    let targetView: ViewId = "timeline";
    let kind: GlobalSearchResultKind = "log";
    let domainLabel = "Log";

    if (entry.isAchievement) {
      targetView = "achievements";
      kind = "achievement";
      domainLabel = "Achievement";
    } else if (entry.type === "event") {
      targetView = "events";
      kind = "event";
      domainLabel = "Event";
    } else if (isFocusTask) {
      targetView = "focus";
      kind = "task";
      domainLabel = isAutofocusEntry
        ? `Autofocus ${AUTOFOCUS_TYPE_META[getAutofocusEntryType(entry)].label}`
        : "Focus Task";
    } else if (isAutofocusEntry && !isVisibleOnTimeline(entry)) {
      targetView = "focus";
      kind = "task";
      domainLabel = `Autofocus ${AUTOFOCUS_TYPE_META[getAutofocusEntryType(entry)].label}`;
    } else if (entry.type === "task") {
      targetView = "timeline";
      kind = "task";
      domainLabel =
        isAutofocusEntry && entry.autofocusResolution === "reentered"
          ? "Autofocus Log"
          : entry.completed
            ? "Completed Task"
            : "Task";
    } else if (entry.type === "timeblock") {
      targetView = "timeline";
      kind = "timeblock";
      domainLabel = "Timeblock";
    }

    if (hiddenViewsSet.has(targetView) || !isViewInScope(targetView, scope)) {
      continue;
    }

    const cleanTitle = getCleanTitle(entry) || `Untitled ${domainLabel}`;
    const bodyHtml =
      noteBodiesMap.get(entry.id)?.content || getEffectiveEntryContent(entry);
    const autofocusLogsText = (entry.autofocusLogs || [])
      .map((l) => l.text)
      .join(" ");
    const plainBody =
      stripHtmlToText(bodyHtml) ||
      entry.contentPreview ||
      autofocusLogsText ||
      "";
    const linkedListTitles = (entry.listIds || [])
      .map((id) => listTitleById.get(id))
      .filter(Boolean)
      .join(" ");
    const bodyHit = plainBody.toLowerCase().includes(normalizedQuery);
    const score = scoreFieldMatches(
      normalizedQuery,
      cleanTitle,
      [
        entry.location,
        entry.autofocusAttribution,
        autofocusLogsText,
        (entry.tags || []).join(" "),
        (entry.identityLabels || []).join(" "),
        entry.proofTakeaway,
        linkedListTitles,
      ],
      bodyHit,
      entry.pinned ? 8 : 0,
    );

    if (score > 0) {
      const dayKey = getEntryDayKey(entry, { logCreatedOnly });
      const tabLabel =
        targetView === "focus" && entry.tabId
          ? workspace.customTabs?.find((t) => t.id === entry.tabId)?.name
          : undefined;
      const subtitleParts = [
        tabLabel || formatCompactDayHeading(dayKey),
        entry.location || undefined,
      ].filter(Boolean);

      results.push({
        id: `entry:${entry.id}`,
        kind,
        viewId: targetView,
        domainLabel,
        title: cleanTitle,
        subtitle: subtitleParts.join(" · "),
        snippet: bodyHit
          ? makeSnippet(plainBody, normalizedQuery)
          : entry.proofTakeaway
            ? makeSnippet(entry.proofTakeaway, normalizedQuery)
            : undefined,
        updatedAtMs: parseIsoMs(
          entry.updatedAt || entry.completedAt || entry.scheduledAt || entry.createdAt,
        ),
        score,
        action: {
          kind: "domain",
          payload: {
            sourceKind:
              kind === "achievement"
                ? "achievement"
                : kind === "event"
                  ? "event"
                  : kind === "task"
                    ? "task"
                    : "log",
            sourceId: entry.id,
            viewId: targetView,
            tabId: entry.tabId ?? null,
            dateKey: dayKey,
            highlightOnly: true,
          },
        },
      });
    }
  }

  // Focus Scratchpads & Custom Focus Tabs
  if (!hiddenViewsSet.has("focus") && isViewInScope("focus", scope)) {
    for (const tab of workspace.customTabs ?? []) {
      const score = scoreFieldMatches(normalizedQuery, tab.name);
      if (score > 0) {
        results.push({
          id: `focus-tab:${tab.id}`,
          kind: "focus_tab",
          viewId: "focus",
          domainLabel: "Focus Tab",
          title: tab.name,
          subtitle: "Custom Focus Tab",
          accentColor: tab.color,
          updatedAtMs: parseIsoMs(tab.updatedAt || tab.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "focus_tab",
              sourceId: tab.id,
              viewId: "focus",
              tabId: tab.id,
              highlightOnly: true,
            },
          },
        });
      }
    }

    for (const card of workspace.scratchpads ?? []) {
      if (card.archived) continue;
      const plain = stripHtmlToText(card.content || "");
      const title = card.title?.trim() || plain.slice(0, 60) || "Scratchpad Note";
      const bodyHit = plain.toLowerCase().includes(normalizedQuery);
      const labelsStr = (card.labels || []).join(" ");
      const score = scoreFieldMatches(
        normalizedQuery,
        title,
        [labelsStr],
        bodyHit,
        card.pinned ? 6 : 0,
      );
      if (score > 0) {
        results.push({
          id: `scratchpad:${card.id}`,
          kind: "scratchpad",
          viewId: "focus",
          domainLabel: "Scratchpad",
          title,
          subtitle: card.labels?.length ? card.labels.join(" · ") : "Focus Scratchpad",
          snippet: bodyHit ? makeSnippet(plain, normalizedQuery) : undefined,
          updatedAtMs: parseIsoMs(card.updatedAt || card.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "scratchpad",
              sourceId: card.id,
              viewId: "focus",
              subView: "scratchpad",
              highlightOnly: true,
            },
          },
        });
      }
    }
  }

  // Habits
  if (!hiddenViewsSet.has("habits") && isViewInScope("habits", scope)) {
    const todayKey = getTodayKey();
    for (const habit of workspace.habits) {
      const score = scoreFieldMatches(normalizedQuery, habit.title, [
        habit.purpose,
        habit.frequencyType,
      ]);
      if (score > 0) {
        const doneToday = Boolean(habit.completions[todayKey]);
        results.push({
          id: `habit:${habit.id}`,
          kind: "habit",
          viewId: "habits",
          domainLabel: "Habit",
          title: habit.title,
          subtitle: [
            habit.purpose || habit.frequencyType,
            doneToday ? "Done today" : undefined,
          ]
            .filter(Boolean)
            .join(" · "),
          dynamicIcon: habit.icon,
          accentColor: habit.color,
          updatedAtMs: parseIsoMs(habit.updatedAt || habit.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "habit",
              sourceId: habit.id,
              viewId: "habits",
              highlightOnly: true,
            },
          },
        });
      }
    }
  }

  // 5. AI Vault (Folders, Chats, and Individual Conversation Turns)
  if (!hiddenViewsSet.has("ai-vault") && isViewInScope("ai-vault", scope)) {
    const folderMap = new Map(
      (workspace.aiChatFolders ?? []).map((f) => [f.id, f]),
    );

    for (const folder of workspace.aiChatFolders ?? []) {
      const score = scoreFieldMatches(normalizedQuery, folder.name);
      if (score > 0) {
        results.push({
          id: `ai-folder:${folder.id}`,
          kind: "ai_folder",
          viewId: "ai-vault",
          domainLabel: "AI Folder",
          title: folder.name,
          subtitle: "AI Vault Folder",
          dynamicIcon: folder.icon || "Folder",
          updatedAtMs: parseIsoMs(folder.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "ai_folder",
              sourceId: folder.id,
              viewId: "ai-vault",
              folderId: folder.id,
            },
          },
        });
      }
    }

    for (const chat of workspace.aiChats ?? []) {
      const folder = chat.folderId ? folderMap.get(chat.folderId) : null;
      const bodyRec = aiChatBodiesMap.get(chat.id);
      let matchedTurnId: string | undefined;
      let matchedTurnSnippet: string | undefined;

      if (bodyRec) {
        for (const turn of bodyRec.turns || []) {
          const turnPlain = stripHtmlToText(turn.contentHtml || "");
          if (turnPlain.toLowerCase().includes(normalizedQuery)) {
            matchedTurnId = turn.id;
            matchedTurnSnippet = makeSnippet(turnPlain, normalizedQuery);
            break;
          }
        }
        if (!matchedTurnSnippet && bodyRec.annotations) {
          for (const ann of bodyRec.annotations) {
            if (
              matchesAny([ann.quoteText, ann.comment], normalizedQuery)
            ) {
              matchedTurnId = ann.turnId;
              matchedTurnSnippet = makeSnippet(
                ann.comment || ann.quoteText,
                normalizedQuery,
              );
              break;
            }
          }
        }
      } else if (
        chat.previewPrompt &&
        chat.previewPrompt.toLowerCase().includes(normalizedQuery)
      ) {
        matchedTurnSnippet = makeSnippet(chat.previewPrompt, normalizedQuery);
      }

      const bodyHit =
        Boolean(matchedTurnSnippet) ||
        Boolean(bodyRec?.searchText?.toLowerCase().includes(normalizedQuery));
      const score = scoreFieldMatches(
        normalizedQuery,
        chat.title || "Untitled Chat",
        [
          chat.topic,
          chat.model,
          chat.platform,
          (chat.tags || []).join(" "),
          chat.previewPrompt,
          folder?.name,
        ],
        bodyHit,
        chat.favorite ? 8 : 0,
      );

      if (score > 0) {
        const subtitleParts = [
          chat.platform,
          chat.topic || folder?.name,
          `${chat.turnCount} turns`,
        ].filter(Boolean);
        results.push({
          id: `ai-chat:${chat.id}`,
          kind: "ai_chat",
          viewId: "ai-vault",
          domainLabel: "AI Vault",
          title: chat.title || "Untitled Chat",
          subtitle: subtitleParts.join(" · "),
          snippet: matchedTurnSnippet,
          supportsNewTab: true,
          updatedAtMs: parseIsoMs(chat.updatedAt || chat.createdAt),
          score,
          action: {
            kind: "ai_chat",
            payload: { chatId: chat.id, turnId: matchedTurnId },
          },
        });
      }
    }
  }

  // 6. Library (Books, Highlights, Bookmarks, Folders)
  if (!hiddenViewsSet.has("library") && isViewInScope("library", scope)) {
    const bookById = new Map(workspace.books.map((b) => [b.id, b]));

    for (const folder of workspace.libraryFolders ?? []) {
      const score = scoreFieldMatches(normalizedQuery, folder.name);
      if (score > 0) {
        results.push({
          id: `lib-folder:${folder.id}`,
          kind: "library_folder",
          viewId: "library",
          domainLabel: "Book Folder",
          title: folder.name,
          subtitle: "Library Folder",
          dynamicIcon: folder.icon || "Folder",
          updatedAtMs: folder.createdAt || 0,
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "library_folder",
              sourceId: folder.id,
              viewId: "library",
              folderId: folder.id,
            },
          },
        });
      }
    }

    for (const book of workspace.books) {
      const descPlain = stripHtmlToText(book.description || "");
      const notesPlain = stripHtmlToText(book.readingNotes || "");
      const bodyHit =
        descPlain.toLowerCase().includes(normalizedQuery) ||
        notesPlain.toLowerCase().includes(normalizedQuery);
      const score = scoreFieldMatches(
        normalizedQuery,
        book.title || "Untitled Book",
        [
          book.author,
          book.subtitle,
          book.series,
          book.publisher,
          (book.tags || []).join(" "),
        ],
        bodyHit,
        book.isFavorite ? 8 : 0,
      );
      if (score > 0) {
        results.push({
          id: `book:${book.id}`,
          kind: "book",
          viewId: "library",
          domainLabel: "Book",
          title: book.title || "Untitled Book",
          subtitle: [
            book.author || "Unknown Author",
            book.format.toUpperCase(),
            `${Math.round(book.progress || 0)}%`,
          ].join(" · "),
          snippet: bodyHit
            ? makeSnippet(notesPlain || descPlain, normalizedQuery)
            : undefined,
          updatedAtMs: book.lastReadAt || book.addedAt || 0,
          score,
          action: {
            kind: "book",
            payload: {
              bookId: book.id,
              unitIndex: book.currentLocation?.unitIndex ?? 0,
              scrollRatio: book.currentLocation?.scrollRatio ?? 0,
            },
          },
        });
      }
    }

    for (const hl of workspace.bookHighlights ?? []) {
      const book = bookById.get(hl.bookId);
      const notePlain = stripHtmlToText(hl.note || "");
      const score = scoreFieldMatches(
        normalizedQuery,
        hl.selectedText || "Book Highlight",
        [notePlain, book?.title],
      );
      if (score > 0) {
        results.push({
          id: `highlight:${hl.id}`,
          kind: "highlight",
          viewId: "library",
          domainLabel: "Highlight",
          title:
            hl.selectedText.length > 72
              ? `“${hl.selectedText.slice(0, 71)}…”`
              : `“${hl.selectedText}”`,
          subtitle: book?.title || "Library Book",
          snippet: notePlain ? makeSnippet(notePlain, normalizedQuery) : undefined,
          updatedAtMs: hl.createdAt || 0,
          score: score - 5,
          action: {
            kind: "book",
            payload: {
              bookId: hl.bookId,
              unitIndex: hl.unitIndex,
              scrollRatio: 0,
            },
          },
        });
      }
    }

    for (const bm of workspace.bookBookmarks ?? []) {
      const book = bookById.get(bm.bookId);
      const score = scoreFieldMatches(normalizedQuery, bm.label || "Bookmark", [
        bm.excerpt,
        book?.title,
      ]);
      if (score > 0) {
        results.push({
          id: `bookmark:${bm.id}`,
          kind: "bookmark",
          viewId: "library",
          domainLabel: "Bookmark",
          title: bm.label || "Bookmark",
          subtitle: book?.title || "Library Book",
          snippet: bm.excerpt ? makeSnippet(bm.excerpt, normalizedQuery) : undefined,
          updatedAtMs: bm.createdAt || 0,
          score: score - 10,
          action: {
            kind: "book",
            payload: {
              bookId: bm.bookId,
              unitIndex: bm.unitIndex,
              scrollRatio: bm.scrollRatio ?? 0,
            },
          },
        });
      }
    }
  }

  // 7. Dossier (Bio Entries, Projects, Skills, Resumes V1/V2)
  if (!hiddenViewsSet.has("dossier") && isViewInScope("dossier", scope)) {
    const bio = workspace.dossierBio;
    if (bio) {
      for (const header of bio.headers || []) {
        const score = scoreFieldMatches(
          normalizedQuery,
          header.fullName || header.label || "Bio Header",
          [header.headline, header.location, header.email, header.label],
        );
        if (score > 0) {
          results.push({
            id: `dossier-header:${header.id}`,
            kind: "dossier_bio",
            viewId: "dossier",
            domainLabel: "Dossier Bio",
            title: header.fullName || header.label || "Bio Header",
            subtitle: header.headline || header.label || "Header Profile",
            updatedAtMs: parseIsoMs(header.updatedAt),
            score,
            action: {
              kind: "domain",
              payload: {
                sourceKind: "dossier_bio",
                sourceId: header.id,
                viewId: "dossier",
                subView: "bio",
              },
            },
          });
        }
      }

      for (const sum of bio.summaries || []) {
        const score = scoreFieldMatches(
          normalizedQuery,
          sum.titleTag || sum.targetRole || "Bio Summary",
          [sum.targetRole],
          sum.text.toLowerCase().includes(normalizedQuery),
        );
        if (score > 0) {
          results.push({
            id: `dossier-sum:${sum.id}`,
            kind: "dossier_bio",
            viewId: "dossier",
            domainLabel: "Dossier Bio",
            title: sum.titleTag || sum.targetRole || "Summary",
            subtitle: sum.targetRole || "Bio Summary",
            snippet: makeSnippet(sum.text, normalizedQuery),
            updatedAtMs: parseIsoMs(sum.updatedAt),
            score,
            action: {
              kind: "domain",
              payload: {
                sourceKind: "dossier_bio",
                sourceId: sum.id,
                viewId: "dossier",
                subView: "bio",
              },
            },
          });
        }
      }

      for (const item of bio.timelineEntries || []) {
        const bulletText = (item.bullets || []).map((b) => b.text).join(" ");
        const bodyHit =
          (item.summary || "").toLowerCase().includes(normalizedQuery) ||
          bulletText.toLowerCase().includes(normalizedQuery);
        const score = scoreFieldMatches(
          normalizedQuery,
          item.title || item.organization || "Timeline Entry",
          [item.organization, item.location, (item.tags || []).join(" ")],
          bodyHit,
        );
        if (score > 0) {
          results.push({
            id: `dossier-exp:${item.id}`,
            kind: "dossier_bio",
            viewId: "dossier",
            domainLabel: "Dossier Bio",
            title: item.title || item.organization,
            subtitle: [item.organization, item.startDate && `${item.startDate}–${item.endDate || "Present"}`]
              .filter(Boolean)
              .join(" · "),
            snippet: bodyHit
              ? makeSnippet(bulletText || item.summary || "", normalizedQuery)
              : undefined,
            updatedAtMs: parseIsoMs(item.updatedAt),
            score,
            action: {
              kind: "domain",
              payload: {
                sourceKind: "dossier_bio",
                sourceId: item.id,
                viewId: "dossier",
                subView: "bio",
              },
            },
          });
        }
      }

      for (const proj of bio.projects || []) {
        const bulletText = (proj.bullets || []).map((b) => b.text).join(" ");
        const stackStr = (proj.techStack || []).join(" ");
        const bodyHit =
          (proj.summary || "").toLowerCase().includes(normalizedQuery) ||
          bulletText.toLowerCase().includes(normalizedQuery);
        const score = scoreFieldMatches(
          normalizedQuery,
          proj.name || "Project",
          [proj.roleOrContext, stackStr],
          bodyHit,
        );
        if (score > 0) {
          results.push({
            id: `dossier-proj:${proj.id}`,
            kind: "dossier_bio",
            viewId: "dossier",
            domainLabel: "Dossier Project",
            title: proj.name,
            subtitle: [proj.roleOrContext, proj.timeframe].filter(Boolean).join(" · "),
            snippet: bodyHit
              ? makeSnippet(proj.summary || bulletText, normalizedQuery)
              : undefined,
            updatedAtMs: parseIsoMs(proj.updatedAt),
            score,
            action: {
              kind: "domain",
              payload: {
                sourceKind: "dossier_bio",
                sourceId: proj.id,
                viewId: "dossier",
                subView: "bio",
              },
            },
          });
        }
      }

      for (const sg of bio.skillGroups || []) {
        const tokensStr = (sg.skills || []).map((s) => s.name).join(", ");
        const score = scoreFieldMatches(normalizedQuery, sg.category, [tokensStr]);
        if (score > 0) {
          results.push({
            id: `dossier-skill:${sg.id}`,
            kind: "dossier_bio",
            viewId: "dossier",
            domainLabel: "Dossier Skills",
            title: sg.category,
            subtitle: "Skill Group",
            snippet: makeSnippet(tokensStr, normalizedQuery),
            updatedAtMs: parseIsoMs(sg.updatedAt),
            score: score - 5,
            action: {
              kind: "domain",
              payload: {
                sourceKind: "dossier_bio",
                sourceId: sg.id,
                viewId: "dossier",
                subView: "bio",
              },
            },
          });
        }
      }
    }

    for (const resume of workspace.dossierResumes ?? []) {
      const jobsText = (resume.jobs || [])
        .map((j) => `${j.title} ${j.company}`)
        .join(" ");
      const score = scoreFieldMatches(
        normalizedQuery,
        resume.title || "Untitled Resume",
        [
          resume.targetRole,
          (resume.tags || []).join(" "),
          resume.header?.fullName,
          jobsText,
        ],
      );
      if (score > 0) {
        const subView = resume.v2 ? "resume-v2" : "resume";
        results.push({
          id: `dossier-resume:${resume.id}`,
          kind: "dossier_resume",
          viewId: "dossier",
          domainLabel: resume.v2 ? "Resume V2" : "Resume",
          title: resume.title || "Untitled Resume",
          subtitle: resume.targetRole || (resume.v2 ? "Resume V2" : "Resume V1"),
          updatedAtMs: parseIsoMs(resume.updatedAt || resume.createdAt),
          score: score + 5,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "dossier_resume",
              sourceId: resume.id,
              viewId: "dossier",
              subView,
              resumeVariant: resume.v2 ? "v2" : "v1",
            },
          },
        });
      }
    }
  }

  // 8. Contacts (Circles & Contacts)
  if (!hiddenViewsSet.has("contacts") && isViewInScope("contacts", scope)) {
    for (const circle of workspace.contactCircles ?? []) {
      const score = scoreFieldMatches(normalizedQuery, circle.name, [
        circle.description,
      ]);
      if (score > 0) {
        results.push({
          id: `circle:${circle.id}`,
          kind: "contact_circle",
          viewId: "contacts",
          domainLabel: "Circle",
          title: circle.name,
          subtitle: circle.description || "Contact Circle",
          accentColor: circle.color,
          updatedAtMs: parseIsoMs(circle.updatedAt || circle.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "contact_circle",
              sourceId: circle.id,
              viewId: "contacts",
            },
          },
        });
      }
    }

    for (const contact of workspace.contacts ?? []) {
      const fullName =
        `${contact.firstName || ""} ${contact.lastName || ""}`.trim() ||
        contact.nickname ||
        "Unnamed Contact";
      const bioHtml =
        contactBodiesMap.get(contact.id)?.bioHtml ||
        getEffectiveContactBio(contact);
      const bioPlain = stripHtmlToText(bioHtml) || contact.bioPreview || "";
      const contactMetaStr = [
        contact.nickname,
        contact.company,
        contact.jobTitle,
        ...(contact.tags || []),
        ...(contact.emails || []).map((e) => e.value),
        ...(contact.phones || []).map((p) => p.value),
        ...(contact.socialHandles || []).map((s) => s.value),
      ]
        .filter(Boolean)
        .join(" ");
      const bodyHit = bioPlain.toLowerCase().includes(normalizedQuery);
      const score = scoreFieldMatches(
        normalizedQuery,
        fullName,
        [contactMetaStr],
        bodyHit,
        contact.favorite ? 8 : 0,
      );
      if (score > 0) {
        results.push({
          id: `contact:${contact.id}`,
          kind: "contact",
          viewId: "contacts",
          domainLabel: "Contact",
          title: fullName,
          subtitle:
            [contact.jobTitle, contact.company].filter(Boolean).join(" at ") ||
            contact.closeness,
          snippet: bodyHit ? makeSnippet(bioPlain, normalizedQuery) : undefined,
          accentColor: contact.avatarColor,
          updatedAtMs: parseIsoMs(contact.updatedAt || contact.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "contact",
              sourceId: contact.id,
              viewId: "contacts",
            },
          },
        });
      }
    }
  }

  // 9. Finance (Accounts, Subscriptions, Transactions)
  if (!hiddenViewsSet.has("finance") && isViewInScope("finance", scope)) {
    const accountMap = new Map(
      (workspace.financeAccounts ?? []).map((a) => [a.id, a]),
    );
    const catMap = new Map(
      (workspace.financeCategories ?? []).map((c) => [c.id, c]),
    );

    for (const acc of workspace.financeAccounts ?? []) {
      const score = scoreFieldMatches(normalizedQuery, acc.name, [
        acc.type,
        acc.currency,
        acc.notes,
      ]);
      if (score > 0) {
        results.push({
          id: `fin-acc:${acc.id}`,
          kind: "finance_account",
          viewId: "finance",
          domainLabel: "Account",
          title: acc.name,
          subtitle: `${acc.type} · ${acc.currency}`,
          accentColor: acc.color,
          updatedAtMs: parseIsoMs(acc.updatedAt || acc.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "finance_account",
              sourceId: acc.id,
              viewId: "finance",
              subView: "accounts",
              highlightOnly: true,
            },
          },
        });
      }
    }

    for (const sub of workspace.financeSubscriptions ?? []) {
      const cat = catMap.get(sub.categoryId);
      const score = scoreFieldMatches(normalizedQuery, sub.name, [
        cat?.name,
        sub.currency,
        sub.billingCycle,
        sub.notes,
      ]);
      if (score > 0) {
        results.push({
          id: `fin-sub:${sub.id}`,
          kind: "finance_sub",
          viewId: "finance",
          domainLabel: "Subscription",
          title: sub.name,
          subtitle: `${sub.amount} ${sub.currency} · ${sub.billingCycle}`,
          snippet: sub.notes ? makeSnippet(sub.notes, normalizedQuery) : undefined,
          updatedAtMs: parseIsoMs(sub.updatedAt || sub.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "finance_subscription",
              sourceId: sub.id,
              viewId: "finance",
              subView: "subscriptions",
              highlightOnly: true,
            },
          },
        });
      }
    }

    for (const tx of workspace.financeTransactions ?? []) {
      const acc = accountMap.get(tx.accountId);
      const cat = tx.categoryId ? catMap.get(tx.categoryId) : null;
      const notePlain = stripHtmlToText(tx.note || "");
      const title =
        tx.merchant?.trim() || cat?.name || `${tx.type} · ${tx.amount} ${tx.currency}`;
      const bodyHit = notePlain.toLowerCase().includes(normalizedQuery);
      const score = scoreFieldMatches(
        normalizedQuery,
        title,
        [cat?.name, acc?.name, tx.dateKey, String(tx.amount), (tx.tags || []).join(" ")],
        bodyHit,
      );
      if (score > 0) {
        results.push({
          id: `fin-tx:${tx.id}`,
          kind: "finance_tx",
          viewId: "finance",
          domainLabel: "Transaction",
          title,
          subtitle: `${tx.dateKey} · ${tx.amount} ${tx.currency}${acc ? ` · ${acc.name}` : ""}`,
          snippet: bodyHit ? makeSnippet(notePlain, normalizedQuery) : undefined,
          updatedAtMs: parseIsoMs(tx.updatedAt || tx.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "finance",
              sourceId: tx.id,
              viewId: "finance",
              subView: "ledger",
              highlightOnly: true,
            },
          },
        });
      }
    }
  }

  // 10. Languages (Profiles, Decks, Items)
  if (!hiddenViewsSet.has("languages") && isViewInScope("languages", scope)) {
    const langMap = new Map((workspace.languages ?? []).map((l) => [l.id, l]));

    for (const prof of workspace.languages ?? []) {
      const score = scoreFieldMatches(normalizedQuery, prof.name, [
        prof.nativeName,
        prof.code,
        prof.scriptHint,
      ]);
      if (score > 0) {
        results.push({
          id: `lang-prof:${prof.id}`,
          kind: "language_profile",
          viewId: "languages",
          domainLabel: "Language",
          title: `${prof.name} (${prof.nativeName})`,
          subtitle: prof.scriptHint || prof.code,
          updatedAtMs: parseIsoMs(prof.updatedAt || prof.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "language_profile",
              sourceId: prof.id,
              viewId: "languages",
              languageId: prof.id,
            },
          },
        });
      }
    }

    for (const deck of workspace.languageDecks ?? []) {
      const lang = langMap.get(deck.languageId);
      const score = scoreFieldMatches(normalizedQuery, deck.name, [
        deck.description,
        lang?.name,
      ]);
      if (score > 0) {
        results.push({
          id: `lang-deck:${deck.id}`,
          kind: "language_deck",
          viewId: "languages",
          domainLabel: "Deck",
          title: deck.name,
          subtitle: lang?.name || "Language Deck",
          updatedAtMs: parseIsoMs(deck.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "language_deck",
              sourceId: deck.id,
              viewId: "languages",
              languageId: deck.languageId,
            },
          },
        });
      }
    }

    for (const item of workspace.languageItems ?? []) {
      const lang = langMap.get(item.languageId);
      const examplesStr = (item.examples || [])
        .map((ex) => `${ex.sentence} ${ex.translation}`)
        .join(" ");
      const notesPlain = stripHtmlToText(
        `${item.nuanceNotes || ""} ${item.rootsAndEtymology || ""}`,
      );
      const bodyHit =
        examplesStr.toLowerCase().includes(normalizedQuery) ||
        notesPlain.toLowerCase().includes(normalizedQuery);
      const score = scoreFieldMatches(
        normalizedQuery,
        item.term,
        [item.reading, item.meaning, item.patternFormula, item.topic, (item.tags || []).join(" ")],
        bodyHit,
        item.favorite ? 8 : 0,
      );
      if (score > 0) {
        results.push({
          id: `lang-item:${item.id}`,
          kind: "language_item",
          viewId: "languages",
          domainLabel: lang?.code || "Language",
          title: item.reading ? `${item.term} (${item.reading})` : item.term,
          subtitle: item.meaning || item.topic,
          snippet: bodyHit
            ? makeSnippet(notesPlain || examplesStr, normalizedQuery)
            : undefined,
          updatedAtMs: parseIsoMs(item.updatedAt || item.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "language",
              sourceId: item.id,
              viewId: "languages",
              languageId: item.languageId,
            },
          },
        });
      }
    }
  }

  // 11. Streamer (Folders, Presets, Streams)
  if (!hiddenViewsSet.has("streamer") && isViewInScope("streamer", scope)) {
    for (const folder of workspace.streamFolders ?? []) {
      const score = scoreFieldMatches(normalizedQuery, folder.name, [
        folder.description,
      ]);
      if (score > 0) {
        results.push({
          id: `stream-folder:${folder.id}`,
          kind: "stream_folder",
          viewId: "streamer",
          domainLabel: "Stream Folder",
          title: folder.name,
          subtitle: folder.description || "Streamer Folder",
          dynamicIcon: folder.icon || "Folder",
          updatedAtMs: parseIsoMs(folder.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "stream_folder",
              sourceId: folder.id,
              viewId: "streamer",
              folderId: folder.id,
            },
          },
        });
      }
    }

    for (const preset of workspace.streamPresets ?? []) {
      const score = scoreFieldMatches(normalizedQuery, preset.name, [
        preset.category,
      ]);
      if (score > 0) {
        results.push({
          id: `stream-preset:${preset.id}`,
          kind: "stream_preset",
          viewId: "streamer",
          domainLabel: "Stream Preset",
          title: preset.name,
          subtitle: `${preset.streamIds.length} streams · ${preset.layoutMode}`,
          dynamicIcon: preset.icon || "MonitorPlay",
          updatedAtMs: parseIsoMs(preset.createdAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "stream_preset",
              sourceId: preset.id,
              viewId: "streamer",
            },
          },
        });
      }
    }

    for (const stream of workspace.streams ?? []) {
      const title = stream.customLabel || stream.title || "Saved Stream";
      const notesPlain = stripHtmlToText(
        `${stream.notes || ""} ${stream.affirmations || ""}`,
      );
      const bodyHit = notesPlain.toLowerCase().includes(normalizedQuery);
      const score = scoreFieldMatches(
        normalizedQuery,
        title,
        [stream.title, stream.channel, stream.category, (stream.tags || []).join(" ")],
        bodyHit,
        stream.favorite ? 8 : 0,
      );
      if (score > 0) {
        results.push({
          id: `stream:${stream.id}`,
          kind: "stream",
          viewId: "streamer",
          domainLabel: "Streamer",
          title,
          subtitle: [stream.channel, stream.category].filter(Boolean).join(" · "),
          snippet: bodyHit ? makeSnippet(notesPlain, normalizedQuery) : undefined,
          updatedAtMs: parseIsoMs(stream.addedAt),
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "stream",
              sourceId: stream.id,
              viewId: "streamer",
            },
          },
        });
      }
    }
  }

  // 12. Audio (Playlists, Mix Presets, Tracks)
  if (!hiddenViewsSet.has("audio") && isViewInScope("audio", scope)) {
    for (const pl of workspace.audioPlaylists ?? []) {
      const score = scoreFieldMatches(normalizedQuery, pl.name, [pl.description]);
      if (score > 0) {
        results.push({
          id: `audio-pl:${pl.id}`,
          kind: "audio_playlist",
          viewId: "audio",
          domainLabel: "Playlist",
          title: pl.name,
          subtitle: `${pl.trackIds.length} tracks`,
          updatedAtMs: pl.updatedAt || pl.createdAt || 0,
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "audio_playlist",
              sourceId: pl.id,
              viewId: "audio",
            },
          },
        });
      }
    }

    for (const preset of workspace.audioMixPresets ?? []) {
      const score = scoreFieldMatches(normalizedQuery, preset.name, [
        preset.category,
      ]);
      if (score > 0) {
        results.push({
          id: `audio-preset:${preset.id}`,
          kind: "audio_preset",
          viewId: "audio",
          domainLabel: "Mix Preset",
          title: preset.name,
          subtitle: `${preset.slots.length} layers`,
          updatedAtMs: preset.createdAt || 0,
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "audio_mix_preset",
              sourceId: preset.id,
              viewId: "audio",
            },
          },
        });
      }
    }

    for (const track of workspace.audioTracks ?? []) {
      const title = track.title || track.fileName || "Audio Track";
      const notesPlain = stripHtmlToText(track.notes || "");
      const bodyHit = notesPlain.toLowerCase().includes(normalizedQuery);
      const score = scoreFieldMatches(
        normalizedQuery,
        title,
        [track.artist, track.album, track.genre, (track.tags || []).join(" ")],
        bodyHit,
        track.isFavorite ? 8 : 0,
      );
      if (score > 0) {
        results.push({
          id: `audio-track:${track.id}`,
          kind: "audio_track",
          viewId: "audio",
          domainLabel: "Audio",
          title,
          subtitle: [track.artist, track.album, track.format.toUpperCase()]
            .filter(Boolean)
            .join(" · "),
          snippet: bodyHit ? makeSnippet(notesPlain, normalizedQuery) : undefined,
          updatedAtMs: track.updatedAt || track.addedAt || 0,
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "audio",
              sourceId: track.id,
              viewId: "audio",
            },
          },
        });
      }
    }
  }

  // Level-Up Resources & Skill Nodes
  if (!hiddenViewsSet.has("level-up") && isViewInScope("level-up", scope)) {
    for (const res of workspace.levelUpResources ?? []) {
      const score = scoreFieldMatches(
        normalizedQuery,
        res.title,
        [
          res.platformOrAuthor,
          res.format,
          res.status,
          res.type,
          res.mode,
          res.description || "",
          res.nextStep || "",
        ],
        false,
        res.status === "active" ? 12 : 0,
      );
      if (score > 0) {
        results.push({
          id: `lu-res:${res.id}`,
          kind: "level_up_resource",
          viewId: "level-up",
          domainLabel: "Level-Up",
          title: res.title,
          subtitle: [
            res.status === "active" && res.slotIndex
              ? `Slot ${res.slotIndex}`
              : res.status.charAt(0).toUpperCase() + res.status.slice(1),
            res.format,
            res.platformOrAuthor,
          ]
            .filter(Boolean)
            .join(" · "),
          snippet: res.nextStep || res.description || undefined,
          updatedAtMs: Date.parse(res.updatedAt || res.createdAt || "") || 0,
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "level_up_resource",
              sourceId: res.id,
              viewId: "level-up",
              subView: res.status === "completed" || res.status === "dropped" ? "archive" : "cockpit",
            },
          },
        });
      }
    }

    for (const skill of workspace.levelUpSkills ?? []) {
      const score = scoreFieldMatches(
        normalizedQuery,
        skill.name,
        [
          skill.family,
          skill.domain,
          skill.level,
          skill.status,
          skill.notes || "",
          skill.proofOfWork.map((p) => p.title).join(" "),
        ],
        false,
        skill.status === "leveling-up" ? 8 : skill.status === "self-identity" ? 6 : 0,
      );
      if (score > 0) {
        results.push({
          id: `lu-skill:${skill.id}`,
          kind: "level_up_skill",
          viewId: "level-up",
          domainLabel: "Skill Tree",
          title: skill.name,
          subtitle: `${skill.family} · ${skill.domain} · ${skill.level}`,
          snippet: skill.notes || undefined,
          updatedAtMs: Date.parse(skill.updatedAt || skill.createdAt || "") || 0,
          score,
          action: {
            kind: "domain",
            payload: {
              sourceKind: "level_up_skill",
              sourceId: skill.id,
              viewId: "level-up",
              subView: "skill-tree",
            },
          },
        });
      }
    }
  }

  // Fallback check so unused import lint doesn't flag VIEW_META_MAP
  void VIEW_META_MAP;

  return results
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.updatedAtMs - a.updatedAtMs;
    })
    .slice(0, 60);
}
