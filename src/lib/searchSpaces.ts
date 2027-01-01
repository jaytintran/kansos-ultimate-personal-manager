import {
  buildGlobalSearchResults,
  type GlobalSearchResultItem,
  type GlobalSearchResultKind,
} from "./globalSearchIndex";
import { getNoteEffectiveMeta } from "./notePreviewCache";
import { buildListTreeIndex, getDescendantListIds } from "./listTree";
import { VIEW_META_MAP } from "./viewNavigation";
import { stripHtmlToText } from "../utils/date";
import { getListItemBookLink } from "../utils/listBookLinks";
import { parseYouTubeUrl } from "../utils/youtube";
import type {
  AiChatRecord,
  BookHighlight,
  BookRecord,
  ContactRecord,
  Entry,
  Habit,
  KansoWorkspace,
  ListCollection,
  ListItem,
  NoteBodyRecord,
  ListItemBodyRecord,
  ContactBodyRecord,
  AiChatBodyRecord,
  NoteNotebook,
  SavedSearchSpace,
  SearchSpaceFilters,
  ViewId,
} from "../types";

export type SearchScopeMode = "notes_lists" | "all";

export interface SearchAnchorTier {
  id: string;
  kind:
    | "notebook"
    | "list"
    | "tag"
    | "source"
    | "type"
    | "status"
    | "flag"
    | "text";
  value: string;
  label: string;
  subtitle?: string;
}

export interface ParsedSearchQuery {
  freeText: string;
  types: string[];
  tags: string[];
  statuses: string[];
  sources: string[];
  pinnedOnly: boolean;
  linksOnly: boolean;
  quotesOnly: boolean;
}

export interface ResolvedSearchCard {
  item: GlobalSearchResultItem;
  entityKind:
    | "note"
    | "list_item"
    | "entry"
    | "habit"
    | "book"
    | "highlight"
    | "bookmark"
    | "ai_chat"
    | "contact"
    | "stream"
    | "audio_track"
    | "language_item"
    | "finance_tx"
    | "finance_sub"
    | "other";
  entityId: string;
  typeGroup: string;
  typeLabel: string;
  viewLabel: string;
  title: string;
  excerpt: string;
  sourceLabel: string;
  sourceKey: string;
  tags: string[];
  topics: string[];
  statusLabel: string;
  statusKey: string;
  pinned: boolean;
  favorite: boolean;
  completed: boolean;
  url?: string;
  coverUrl?: string;
  bookId?: string;
  bookAuthor?: string;
  quote?: string;
  wordCount?: number;
  linkedCount: number;
  updatedAtMs: number;
  paletteSeed: string;
  note?: Entry;
  listItem?: ListItem;
  entry?: Entry;
  habit?: Habit;
  aiChat?: AiChatRecord;
  contact?: ContactRecord;
  list?: ListCollection;
  notebook?: NoteNotebook;
  book?: BookRecord;
  highlight?: BookHighlight;
}

export interface SameVibeMatch {
  card: ResolvedSearchCard;
  score: number;
  reason: string;
}

export const EMPTY_SEARCH_FILTERS: SearchSpaceFilters = {
  types: [],
  tags: [],
  statuses: [],
  sources: [],
  pinnedOnly: false,
  linksOnly: false,
  quotesOnly: false,
};

export const BUILT_IN_SEARCH_SPACES: SavedSearchSpace[] = [
  {
    id: "builtin:all",
    label: "Everything",
    icon: "Compass",
    query: "",
    scopeMode: "all",
    filters: { ...EMPTY_SEARCH_FILTERS },
    builtIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "builtin:notes",
    label: "Notes",
    icon: "FileText",
    query: "",
    scopeMode: "notes_lists",
    filters: { ...EMPTY_SEARCH_FILTERS, types: ["note"] },
    builtIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "builtin:lists",
    label: "Lists",
    icon: "ListTodo",
    query: "",
    scopeMode: "notes_lists",
    filters: { ...EMPTY_SEARCH_FILTERS, types: ["list_item"] },
    builtIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "builtin:links",
    label: "Saved Links",
    icon: "Link2",
    query: "",
    scopeMode: "notes_lists",
    filters: { ...EMPTY_SEARCH_FILTERS, linksOnly: true },
    builtIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "builtin:quotes",
    label: "Book Quotes",
    icon: "Quote",
    query: "",
    scopeMode: "all",
    filters: { ...EMPTY_SEARCH_FILTERS, quotesOnly: true },
    builtIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "builtin:pinned",
    label: "Pinned",
    icon: "Pin",
    query: "",
    scopeMode: "notes_lists",
    filters: { ...EMPTY_SEARCH_FILTERS, pinnedOnly: true },
    builtIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
  {
    id: "builtin:ai",
    label: "AI Chats",
    icon: "Brain",
    query: "",
    scopeMode: "all",
    filters: { ...EMPTY_SEARCH_FILTERS, types: ["ai_chat"] },
    builtIn: true,
    createdAt: "2026-01-01T00:00:00.000Z",
  },
];

const BANNER_PALETTES = [
  { bg: "linear-gradient(135deg, #27374D 0%, #526D82 100%)", fg: "#F8FAFC" },
  { bg: "linear-gradient(135deg, #3C415C 0%, #6A7199 100%)", fg: "#F8FAFC" },
  { bg: "linear-gradient(135deg, #2F4858 0%, #3E7C7A 100%)", fg: "#F8FAFC" },
  { bg: "linear-gradient(135deg, #4A3F35 0%, #7F6A58 100%)", fg: "#FAF7F2" },
  { bg: "linear-gradient(135deg, #344E41 0%, #588157 100%)", fg: "#F7FAF7" },
  { bg: "linear-gradient(135deg, #5C3D46 0%, #8A5E6A 100%)", fg: "#FCF8F9" },
  { bg: "linear-gradient(135deg, #2E3440 0%, #4C566A 100%)", fg: "#F3F4F6" },
  { bg: "linear-gradient(135deg, #3D405B 0%, #6D6A75 100%)", fg: "#F8F8FA" },
];

export function getBannerPalette(seed: string): { bg: string; fg: string } {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return BANNER_PALETTES[hash % BANNER_PALETTES.length];
}

export function extractDomainLabel(rawUrl?: string): string {
  if (!rawUrl) return "";
  try {
    const parsed = new URL(
      /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`,
    );
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

export function resolveYouTubeThumbnail(rawUrl?: string): string | undefined {
  if (!rawUrl) return undefined;
  const info = parseYouTubeUrl(rawUrl);
  if (!info?.videoId) return undefined;
  return `https://img.youtube.com/vi/${info.videoId}/hqdefault.jpg`;
}

export function formatRelativeDate(ms: number): string {
  if (!ms || !Number.isFinite(ms)) return "";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

function normalizeToken(value: string): string {
  return value.trim().toLowerCase();
}

export function parseSearchQueryTokens(rawQuery: string): ParsedSearchQuery {
  const result: ParsedSearchQuery = {
    freeText: "",
    types: [],
    tags: [],
    statuses: [],
    sources: [],
    pinnedOnly: false,
    linksOnly: false,
    quotesOnly: false,
  };
  const freeParts: string[] = [];
  const tokens = rawQuery.trim().split(/\s+/).filter(Boolean);
  for (const tok of tokens) {
    const lower = tok.toLowerCase();
    if (lower.startsWith("#") && tok.length > 1) {
      result.tags.push(lower.slice(1));
      continue;
    }
    const colonIdx = lower.indexOf(":");
    if (colonIdx > 0 && colonIdx < lower.length - 1) {
      const key = lower.slice(0, colonIdx);
      const val = lower.slice(colonIdx + 1);
      if (key === "type" || key === "kind") {
        if (val === "list" || val === "lists" || val === "item") {
          result.types.push("list_item");
        } else if (val === "notes") {
          result.types.push("note");
        } else if (val === "ai" || val === "chat" || val === "chats") {
          result.types.push("ai_chat");
        } else if (val === "quote" || val === "quotes") {
          result.quotesOnly = true;
        } else if (val === "link" || val === "links") {
          result.linksOnly = true;
        } else {
          result.types.push(val);
        }
        continue;
      }
      if (key === "tag") {
        result.tags.push(val.replace(/^#/, ""));
        continue;
      }
      if (key === "status") {
        result.statuses.push(val);
        continue;
      }
      if (key === "source" || key === "in" || key === "from") {
        result.sources.push(val);
        continue;
      }
      if (key === "is") {
        if (val === "pinned" || val === "fav" || val === "favorite") {
          result.pinnedOnly = true;
          continue;
        }
        if (val === "link" || val === "links") {
          result.linksOnly = true;
          continue;
        }
        if (val === "quote" || val === "quotes") {
          result.quotesOnly = true;
          continue;
        }
      }
    }
    freeParts.push(tok);
  }
  result.freeText = freeParts.join(" ");
  return result;
}

const KIND_LABELS: Record<GlobalSearchResultKind, string> = {
  view: "View",
  note: "Note",
  note_scope: "Notebook",
  list_item: "List Item",
  list_scope: "List",
  task: "Task",
  log: "Log",
  timeblock: "Timeblock",
  scratchpad: "Scratchpad",
  focus_tab: "Focus Tab",
  event: "Event",
  habit: "Habit",
  achievement: "Achievement",
  ai_chat: "AI Chat",
  ai_folder: "AI Folder",
  book: "Book",
  highlight: "Highlight",
  bookmark: "Bookmark",
  library_folder: "Shelf",
  dossier_bio: "Dossier Bio",
  dossier_resume: "Resume",
  contact: "Contact",
  contact_circle: "Circle",
  finance_tx: "Transaction",
  finance_sub: "Subscription",
  finance_account: "Account",
  language_item: "Language",
  language_deck: "Deck",
  language_profile: "Language Profile",
  stream: "Stream",
  stream_folder: "Stream Folder",
  stream_preset: "Stream Preset",
  audio_track: "Audio",
  audio_playlist: "Playlist",
  audio_preset: "Audio Preset",
  level_up_resource: "Resource",
  level_up_skill: "Skill",
};

function parseIsoTime(val?: string | number | null): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (!val) return 0;
  const t = Date.parse(val);
  return Number.isFinite(t) ? t : 0;
}

function getViewLabel(viewId: ViewId): string {
  return VIEW_META_MAP[viewId]?.label || viewId;
}

function makeExcerpt(htmlOrText?: string | null, maxLen = 220): string {
  if (!htmlOrText) return "";
  const plain = stripHtmlToText(htmlOrText).replace(/\s+/g, " ").trim();
  if (plain.length <= maxLen) return plain;
  return `${plain.slice(0, maxLen).trimEnd()}…`;
}

export function buildAllResolvedSearchCards(params: {
  workspace: KansoWorkspace;
  rawQuery: string;
  scopeMode: SearchScopeMode;
  filters: SearchSpaceFilters;
  anchors?: SearchAnchorTier[];
  hiddenViewsSet: Set<ViewId>;
  noteBodiesMap?: Map<string, NoteBodyRecord>;
  listItemBodiesMap?: Map<string, ListItemBodyRecord>;
  contactBodiesMap?: Map<string, ContactBodyRecord>;
  aiChatBodiesMap?: Map<string, AiChatBodyRecord>;
}): {
  cards: ResolvedSearchCard[];
  availableTypes: Array<{ key: string; label: string; count: number }>;
  availableTags: Array<{ key: string; count: number }>;
  availableStatuses: Array<{ key: string; label: string; count: number }>;
  availableSources: Array<{ key: string; label: string; count: number }>;
  parsedQuery: ParsedSearchQuery;
} {
  const {
    workspace,
    rawQuery,
    scopeMode,
    filters,
    anchors = [],
    hiddenViewsSet,
    noteBodiesMap = new Map<string, NoteBodyRecord>(),
    listItemBodiesMap = new Map<string, ListItemBodyRecord>(),
    contactBodiesMap = new Map<string, ContactBodyRecord>(),
    aiChatBodiesMap = new Map<string, AiChatBodyRecord>(),
  } = params;
  const parsedQuery = parseSearchQueryTokens(rawQuery);

  const notebookMap = new Map(
    (workspace.noteNotebooks || []).map((n) => [n.id, n]),
  );
  const listMap = new Map(workspace.lists.map((l) => [l.id, l]));
  const bookMap = new Map((workspace.books || []).map((b) => [b.id, b]));
  const entryMap = new Map(workspace.entries.map((e) => [e.id, e]));
  const listItemMap = new Map(workspace.listItems.map((i) => [i.id, i]));
  const habitMap = new Map(workspace.habits.map((h) => [h.id, h]));
  const aiChatMap = new Map((workspace.aiChats || []).map((c) => [c.id, c]));
  const contactMap = new Map((workspace.contacts || []).map((c) => [c.id, c]));
  const highlightMap = new Map(
    (workspace.bookHighlights || []).map((h) => [h.id, h]),
  );
  const { byId: listById, childrenMap: listChildrenMap } = buildListTreeIndex(
    workspace.lists || [],
  );
  const listDescendantCache = new Map<string, Set<string>>();
  const getListFamilyIds = (rootListId: string): Set<string> => {
    const cached = listDescendantCache.get(rootListId);
    if (cached) return cached;
    const ids = new Set(getDescendantListIds(rootListId, listChildrenMap));
    listDescendantCache.set(rootListId, ids);
    return ids;
  };

  // Build candidate cards:
  // When there is free text, lean on the existing 37-kind globalSearchIndex scorer.
  // When empty free text, gather rich workspace records directly sorted by recency.
  const baseCandidates: ResolvedSearchCard[] = [];
  const seenKeys = new Set<string>();

  const pushCard = (card: ResolvedSearchCard) => {
    const key = `${card.entityKind}:${card.entityId}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    baseCandidates.push(card);
  };

  const buildNoteCard = (
    note: Entry,
    scoreItem?: GlobalSearchResultItem,
  ): ResolvedSearchCard => {
    const nb = note.notebookId ? notebookMap.get(note.notebookId) : undefined;
    const meta = getNoteEffectiveMeta(note);
    const updatedAtMs = Math.max(
      parseIsoTime(note.updatedAt),
      parseIsoTime(note.createdAt),
    );
    const linkedCount =
      (note.listItemLinks?.length ?? 0) +
      (note.bookLink ? 1 : 0) +
      (note.wikilinkIds?.length ?? 0);
    const sourceLabel = nb?.name || "Unfiled";
    return {
      item: scoreItem ?? {
        id: `note:${note.id}`,
        kind: "note",
        viewId: "notes",
        domainLabel: "Notes",
        title: note.title || "Untitled Note",
        subtitle: sourceLabel,
        snippet: meta.previewText,
        dynamicIcon: note.icon,
        supportsNewTab: true,
        updatedAtMs,
        score: 0,
        action: {
          kind: "note_item",
          payload: { noteId: note.id },
        },
      },
      entityKind: "note",
      entityId: note.id,
      typeGroup: "note",
      typeLabel: "Note",
      viewLabel: "Notes",
      title: note.title || "Untitled Note",
      excerpt: scoreItem?.snippet || makeExcerpt(meta.previewText || note.content, 240),
      sourceLabel,
      sourceKey: normalizeToken(sourceLabel),
      tags: note.tags || [],
      topics: [],
      statusLabel: note.noteStatus || "active",
      statusKey: normalizeToken(note.noteStatus || "active"),
      pinned: Boolean(note.pinned),
      favorite: Boolean(note.favorite),
      completed: false,
      bookId: note.bookLink?.bookId ?? undefined,
      bookAuthor: note.bookLink?.bookAuthor,
      quote: note.bookLink?.quote,
      wordCount: meta.wordCount,
      linkedCount,
      updatedAtMs,
      paletteSeed: `note:${note.id}`,
      note,
      notebook: nb,
    };
  };

  const buildListItemCard = (
    li: ListItem,
    scoreItem?: GlobalSearchResultItem,
  ): ResolvedSearchCard => {
    const list = listMap.get(li.listId);
    const updatedAtMs = Math.max(
      parseIsoTime(li.updatedAt),
      parseIsoTime(li.createdAt),
    );
    const domain = extractDomainLabel(li.url);
    const ytThumb = resolveYouTubeThumbnail(li.url);
    const linkedNotesCount = workspace.entries.reduce((acc, e) => {
      if (e.type !== "note") return acc;
      if (e.listItemLinks?.some((lk) => lk.listItemId === li.id)) return acc + 1;
      return acc;
    }, 0);
    const sourceLabel = list?.title || li.provider || domain || "Lists";
    const linkedBookRef = getListItemBookLink(li.id);
    const linkedBook = linkedBookRef?.bookId
      ? bookMap.get(linkedBookRef.bookId)
      : undefined;
    return {
      item: scoreItem ?? {
        id: `list-item:${li.id}`,
        kind: "list_item",
        viewId: "lists",
        domainLabel: "Lists",
        title: li.title || "Untitled Item",
        subtitle: sourceLabel,
        snippet: li.contentPreview,
        dynamicIcon: list?.icon,
        accentColor: list?.color,
        supportsNewTab: true,
        updatedAtMs,
        score: 0,
        action: {
          kind: "list_item",
          payload: { listItemId: li.id, revealInList: true },
        },
      },
      entityKind: "list_item",
      entityId: li.id,
      typeGroup: "list_item",
      typeLabel: list?.listType === "reference" ? "Reference" : "List Item",
      viewLabel: "Lists",
      title: li.title || "Untitled Item",
      excerpt:
        scoreItem?.snippet ||
        makeExcerpt(li.contentPreview || li.content, 200) ||
        li.provider ||
        domain ||
        "",
      sourceLabel,
      sourceKey: normalizeToken(sourceLabel),
      tags: li.tags || [],
      topics: li.topics || [],
      statusLabel: li.status,
      statusKey: normalizeToken(li.status),
      pinned: Boolean(li.coreProof),
      favorite: Boolean(li.coreProof),
      completed: li.status === "done",
      url: li.url,
      coverUrl: li.coverUrl || ytThumb,
      bookId: linkedBook?.id ?? linkedBookRef?.bookId ?? undefined,
      bookAuthor: linkedBook?.author ?? linkedBookRef?.bookAuthor,
      wordCount: li.wordCount,
      linkedCount: linkedNotesCount,
      updatedAtMs,
      paletteSeed: `li:${li.id}`,
      listItem: li,
      list,
      book: linkedBook,
    };
  };

  if (parsedQuery.freeText.trim().length > 0) {
    const rawResults = buildGlobalSearchResults({
      workspace,
      query: parsedQuery.freeText,
      scope: "all",
      hiddenViewsSet,
      noteBodiesMap,
      listItemBodiesMap,
      contactBodiesMap,
      aiChatBodiesMap,
    });
    for (const r of rawResults) {
      if (r.kind === "view") continue;
      if (scopeMode === "notes_lists") {
        if (r.kind !== "note" && r.kind !== "list_item") continue;
      }
      if (r.kind === "note" && r.action.kind === "note_item" && r.action.payload.noteId) {
        const note = entryMap.get(r.action.payload.noteId);
        if (note && !note.archived && note.noteStatus !== "archived") {
          pushCard(buildNoteCard(note, r));
          continue;
        }
      }
      if (
        r.kind === "list_item" &&
        r.action.kind === "list_item" &&
        r.action.payload.listItemId
      ) {
        const li = listItemMap.get(r.action.payload.listItemId);
        if (li) {
          pushCard(buildListItemCard(li, r));
          continue;
        }
      }
      if (r.kind === "note_scope" || r.kind === "list_scope") continue;
      pushCard(mapGenericSearchResult(r, workspace, entryMap, habitMap, bookMap, highlightMap, aiChatMap, contactMap));
    }
  } else {
    // Empty query: build serene homepage cards
    if (!hiddenViewsSet.has("notes")) {
      for (const note of workspace.entries) {
        if (
          note.type === "note" &&
          !note.archived &&
          note.noteStatus !== "archived"
        ) {
          pushCard(buildNoteCard(note));
        }
      }
    }
    if (!hiddenViewsSet.has("lists")) {
      for (const li of workspace.listItems) {
        pushCard(buildListItemCard(li));
      }
    }
    if (scopeMode === "all") {
      if (!hiddenViewsSet.has("library")) {
        for (const hl of workspace.bookHighlights || []) {
          const book = bookMap.get(hl.bookId);
          const updatedAtMs = parseIsoTime(hl.createdAt);
          pushCard({
            item: {
              id: `hl:${hl.id}`,
              kind: "highlight",
              viewId: "library",
              domainLabel: "Library",
              title: book?.title || "Book Highlight",
              subtitle: `Unit ${hl.unitIndex + 1}`,
              snippet: hl.selectedText,
              supportsNewTab: false,
              updatedAtMs,
              score: 0,
              action: {
                kind: "book",
                payload: {
                  bookId: hl.bookId,
                  unitIndex: hl.unitIndex,
                  scrollRatio: 0,
                },
              },
            },
            entityKind: "highlight",
            entityId: hl.id,
            typeGroup: "highlight",
            typeLabel: "Highlight",
            viewLabel: "Library",
            title: book?.title || "Book Highlight",
            excerpt: hl.note || "",
            sourceLabel: book?.title || "Library",
            sourceKey: normalizeToken(book?.title || "Library"),
            tags: [],
            topics: [],
            statusLabel: "",
            statusKey: "",
            pinned: false,
            favorite: false,
            completed: false,
            bookId: hl.bookId,
            bookAuthor: book?.author,
            quote: hl.selectedText,
            linkedCount: 0,
            updatedAtMs,
            paletteSeed: `hl:${hl.id}`,
            book,
            highlight: hl,
          });
        }
        for (const book of workspace.books || []) {
          const updatedAtMs = Math.max(
            parseIsoTime(book.lastReadAt),
            parseIsoTime(book.addedAt),
          );
          pushCard({
            item: {
              id: `book:${book.id}`,
              kind: "book",
              viewId: "library",
              domainLabel: "Library",
              title: book.title,
              subtitle: book.author || book.format?.toUpperCase(),
              snippet: book.description || "",
              supportsNewTab: false,
              updatedAtMs,
              score: 0,
              action: {
                kind: "book",
                payload: {
                  bookId: book.id,
                  unitIndex: book.currentLocation?.unitIndex ?? 0,
                  scrollRatio: book.currentLocation?.scrollRatio ?? 0,
                },
              },
            },
            entityKind: "book",
            entityId: book.id,
            typeGroup: "book",
            typeLabel: "Book",
            viewLabel: "Library",
            title: book.title,
            excerpt: book.description
              ? makeExcerpt(book.description, 160)
              : book.author
                ? `by ${book.author}`
                : "",
            sourceLabel: book.author || "Library",
            sourceKey: normalizeToken(book.author || "Library"),
            tags: book.tags || [],
            topics: [],
            statusLabel: book.status || book.format?.toUpperCase() || "",
            statusKey: normalizeToken(book.status || book.format || ""),
            pinned: Boolean(book.isFavorite),
            favorite: Boolean(book.isFavorite),
            completed: book.status === "finished",
            bookId: book.id,
            bookAuthor: book.author,
            linkedCount: (workspace.bookHighlights || []).filter(
              (h) => h.bookId === book.id,
            ).length,
            updatedAtMs,
            paletteSeed: `book:${book.id}`,
            book,
          });
        }
      }
      if (!hiddenViewsSet.has("ai-vault")) {
        for (const chat of workspace.aiChats || []) {
          const updatedAtMs = Math.max(
            parseIsoTime(chat.updatedAt),
            parseIsoTime(chat.createdAt),
          );
          pushCard({
            item: {
              id: `ai:${chat.id}`,
              kind: "ai_chat",
              viewId: "ai-vault",
              domainLabel: "AI Vault",
              title: chat.title || "AI Conversation",
              subtitle: chat.platform,
              snippet: chat.previewPrompt || "",
              supportsNewTab: false,
              updatedAtMs,
              score: 0,
              action: {
                kind: "ai_chat",
                payload: { chatId: chat.id },
              },
            },
            entityKind: "ai_chat",
            entityId: chat.id,
            typeGroup: "ai_chat",
            typeLabel: "AI Chat",
            viewLabel: "AI Vault",
            title: chat.title || "AI Conversation",
            excerpt: makeExcerpt(chat.previewPrompt || chat.topic || "", 200),
            sourceLabel: chat.platform || "AI Vault",
            sourceKey: normalizeToken(chat.platform || "AI Vault"),
            tags: chat.tags || [],
            topics: chat.topic ? [chat.topic] : [],
            statusLabel: chat.platform || "",
            statusKey: normalizeToken(chat.platform || ""),
            pinned: Boolean(chat.favorite),
            favorite: Boolean(chat.favorite),
            completed: false,
            linkedCount: chat.turnCount ?? 0,
            updatedAtMs,
            paletteSeed: `ai:${chat.id}`,
            aiChat: chat,
          });
        }
      }
      for (const entry of workspace.entries) {
        if (entry.type === "note" || entry.archived) continue;
        if (entry.type === "task" && hiddenViewsSet.has("focus")) continue;
        if (entry.type === "event" && hiddenViewsSet.has("events")) continue;
        const viewId: ViewId =
          entry.type === "event"
            ? "events"
            : entry.type === "task"
              ? "focus"
              : "timeline";
        const updatedAtMs = Math.max(
          parseIsoTime(entry.updatedAt),
          parseIsoTime(entry.scheduledAt),
          parseIsoTime(entry.createdAt),
        );
        pushCard({
          item: {
            id: `entry:${entry.id}`,
            kind: entry.type === "event" ? "event" : entry.type === "task" ? "task" : "log",
            viewId,
            domainLabel: getViewLabel(viewId),
            title: entry.title || `Untitled ${entry.type}`,
            subtitle: entry.location || "",
            snippet: makeExcerpt(entry.content, 160),
            supportsNewTab: false,
            updatedAtMs,
            score: 0,
            action: {
              kind: "domain",
              payload: {
                viewId,
                sourceId: entry.id,
                sourceKind:
                  entry.type === "event"
                    ? "event"
                    : entry.type === "task"
                      ? "task"
                      : "log",
              },
            },
          },
          entityKind: "entry",
          entityId: entry.id,
          typeGroup: entry.type,
          typeLabel:
            entry.type === "task"
              ? "Task"
              : entry.type === "event"
                ? "Event"
                : entry.type === "timeblock"
                  ? "Timeblock"
                  : "Log",
          viewLabel: getViewLabel(viewId),
          title: entry.title || `Untitled ${entry.type}`,
          excerpt: makeExcerpt(entry.content, 160),
          sourceLabel: getViewLabel(viewId),
          sourceKey: normalizeToken(getViewLabel(viewId)),
          tags: entry.tags || [],
          topics: [],
          statusLabel: entry.completed ? "done" : entry.focusBucket || "",
          statusKey: normalizeToken(entry.completed ? "done" : entry.focusBucket || "open"),
          pinned: Boolean(entry.pinned),
          favorite: Boolean(entry.favorite),
          completed: Boolean(entry.completed),
          linkedCount: 0,
          updatedAtMs,
          paletteSeed: `entry:${entry.id}`,
          entry,
        });
      }
      if (!hiddenViewsSet.has("contacts")) {
        for (const contact of workspace.contacts || []) {
          if (contact.archived) continue;
          const name = [contact.firstName, contact.lastName]
            .filter(Boolean)
            .join(" ")
            .trim() || contact.nickname || "Contact";
          const updatedAtMs = Math.max(
            parseIsoTime(contact.updatedAt),
            parseIsoTime(contact.createdAt),
          );
          pushCard({
            item: {
              id: `contact:${contact.id}`,
              kind: "contact",
              viewId: "contacts",
              domainLabel: "Contacts",
              title: name,
              subtitle: [contact.jobTitle, contact.company].filter(Boolean).join(" · "),
              snippet: contact.bioPreview || "",
              supportsNewTab: false,
              updatedAtMs,
              score: 0,
              action: {
                kind: "domain",
                payload: {
                  viewId: "contacts",
                  sourceId: contact.id,
                  sourceKind: "contact",
                },
              },
            },
            entityKind: "contact",
            entityId: contact.id,
            typeGroup: "contact",
            typeLabel: "Contact",
            viewLabel: "Contacts",
            title: name,
            excerpt:
              [contact.jobTitle, contact.company].filter(Boolean).join(" · ") ||
              makeExcerpt(contact.bioPreview || contact.bioHtml, 140),
            sourceLabel: contact.company || "Contacts",
            sourceKey: normalizeToken(contact.company || "Contacts"),
            tags: contact.tags || [],
            topics: [],
            statusLabel: contact.closeness || "",
            statusKey: normalizeToken(contact.closeness || ""),
            pinned: Boolean(contact.favorite),
            favorite: Boolean(contact.favorite),
            completed: false,
            linkedCount: contact.relationships?.length ?? 0,
            updatedAtMs,
            paletteSeed: `contact:${contact.id}`,
            contact,
          });
        }
      }
    }
    baseCandidates.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }

  // Gather facet counts BEFORE applying active filters so filter menus stay populated
  const typeCounts = new Map<string, { label: string; count: number }>();
  const tagCounts = new Map<string, number>();
  const statusCounts = new Map<string, { label: string; count: number }>();
  const sourceCounts = new Map<string, { label: string; count: number }>();

  for (const c of baseCandidates) {
    const prevType = typeCounts.get(c.typeGroup);
    typeCounts.set(c.typeGroup, {
      label: c.typeLabel === "Reference" ? "List Item" : c.typeLabel,
      count: (prevType?.count ?? 0) + 1,
    });
    for (const tag of c.tags) {
      const k = normalizeToken(tag);
      if (k) tagCounts.set(k, (tagCounts.get(k) ?? 0) + 1);
    }
    for (const topic of c.topics) {
      const k = normalizeToken(topic);
      if (k) tagCounts.set(k, (tagCounts.get(k) ?? 0) + 1);
    }
    if (c.statusKey) {
      const prevSt = statusCounts.get(c.statusKey);
      statusCounts.set(c.statusKey, {
        label: c.statusLabel || c.statusKey,
        count: (prevSt?.count ?? 0) + 1,
      });
    }
    if (c.sourceKey) {
      const prevSrc = sourceCounts.get(c.sourceKey);
      sourceCounts.set(c.sourceKey, {
        label: c.sourceLabel,
        count: (prevSrc?.count ?? 0) + 1,
      });
    }
  }

  // Merge UI filters + inline query tokens
  const mergedTypes = new Set(
    [...filters.types, ...parsedQuery.types].map(normalizeToken).filter(Boolean),
  );
  const mergedTags = new Set(
    [...filters.tags, ...parsedQuery.tags].map(normalizeToken).filter(Boolean),
  );
  const mergedStatuses = new Set(
    [...filters.statuses, ...parsedQuery.statuses]
      .map(normalizeToken)
      .filter(Boolean),
  );
  const mergedSources = new Set(
    [...filters.sources, ...parsedQuery.sources]
      .map(normalizeToken)
      .filter(Boolean),
  );
  const pinnedOnly = Boolean(filters.pinnedOnly || parsedQuery.pinnedOnly);
  const linksOnly = Boolean(filters.linksOnly || parsedQuery.linksOnly);
  const quotesOnly = Boolean(filters.quotesOnly || parsedQuery.quotesOnly);

  const filtered = baseCandidates.filter((c) => {
    if (mergedTypes.size > 0 && !mergedTypes.has(normalizeToken(c.typeGroup))) {
      return false;
    }
    if (mergedTags.size > 0) {
      const cardTags = new Set(
        [...c.tags, ...c.topics].map(normalizeToken).filter(Boolean),
      );
      for (const reqTag of mergedTags) {
        if (!cardTags.has(reqTag)) return false;
      }
    }
    if (
      mergedStatuses.size > 0 &&
      !mergedStatuses.has(normalizeToken(c.statusKey))
    ) {
      return false;
    }
    if (mergedSources.size > 0) {
      const matchesSource =
        mergedSources.has(normalizeToken(c.sourceKey)) ||
        Array.from(mergedSources).some(
          (src) =>
            c.sourceKey.includes(src) ||
            extractDomainLabel(c.url).includes(src),
        );
      if (!matchesSource) return false;
    }
    if (pinnedOnly && !c.pinned && !c.favorite) return false;
    if (linksOnly && !c.url) return false;
    if (quotesOnly && !c.quote && c.entityKind !== "highlight") return false;

    // Multi-tier Tab-anchored drill-down (cumulative AND across every locked tier)
    for (const anchor of anchors) {
      const valNorm = normalizeToken(anchor.value);
      if (anchor.kind === "notebook") {
        if (
          c.entityKind !== "note" ||
          (c.note?.notebookId !== anchor.value &&
            normalizeToken(c.notebook?.name || "") !== valNorm)
        ) {
          return false;
        }
      } else if (anchor.kind === "list") {
        if (c.entityKind !== "list_item" || !c.listItem?.listId) {
          return false;
        }
        const matchedRootIds = new Set<string>();
        if (listById.has(anchor.value)) {
          matchedRootIds.add(anchor.value);
        }
        for (const candidateList of workspace.lists || []) {
          if (normalizeToken(candidateList.title) === valNorm) {
            matchedRootIds.add(candidateList.id);
          }
        }
        let inTargetFamily = c.listItem.listId === anchor.value;
        if (!inTargetFamily) {
          for (const rootId of matchedRootIds) {
            if (getListFamilyIds(rootId).has(c.listItem.listId)) {
              inTargetFamily = true;
              break;
            }
          }
        }
        if (!inTargetFamily) {
          return false;
        }
      } else if (anchor.kind === "tag") {
        const cardTags = new Set(
          [...c.tags, ...c.topics].map(normalizeToken).filter(Boolean),
        );
        if (!cardTags.has(valNorm)) return false;
      } else if (anchor.kind === "source") {
        const domain = extractDomainLabel(c.url);
        if (
          !c.sourceKey.includes(valNorm) &&
          !domain.includes(valNorm) &&
          !normalizeToken(c.listItem?.provider || "").includes(valNorm)
        ) {
          return false;
        }
      } else if (anchor.kind === "type") {
        if (normalizeToken(c.typeGroup) !== valNorm) return false;
      } else if (anchor.kind === "status") {
        if (normalizeToken(c.statusKey) !== valNorm) return false;
      } else if (anchor.kind === "flag") {
        if (valNorm === "pinned" && !c.pinned && !c.favorite) return false;
        if (valNorm === "links" && !c.url) return false;
        if (
          valNorm === "quotes" &&
          !c.quote &&
          c.entityKind !== "highlight"
        ) {
          return false;
        }
      } else if (anchor.kind === "text") {
        const haystack = [
          c.title,
          c.excerpt,
          c.sourceLabel,
          c.quote || "",
          c.url || "",
          ...c.tags,
          ...c.topics,
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(valNorm)) return false;
      }
    }
    return true;
  });

  return {
    cards: filtered,
    availableTypes: Array.from(typeCounts.entries())
      .map(([key, v]) => ({ key, label: v.label, count: v.count }))
      .sort((a, b) => b.count - a.count),
    availableTags: Array.from(tagCounts.entries())
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 32),
    availableStatuses: Array.from(statusCounts.entries())
      .map(([key, v]) => ({ key, label: v.label, count: v.count }))
      .sort((a, b) => b.count - a.count),
    availableSources: Array.from(sourceCounts.entries())
      .map(([key, v]) => ({ key, label: v.label, count: v.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 24),
    parsedQuery,
  };
}

function mapGenericSearchResult(
  r: GlobalSearchResultItem,
  workspace: KansoWorkspace,
  entryMap: Map<string, Entry>,
  habitMap: Map<string, Habit>,
  bookMap: Map<string, BookRecord>,
  highlightMap: Map<string, BookHighlight>,
  aiChatMap: Map<string, AiChatRecord>,
  contactMap: Map<string, ContactRecord>,
): ResolvedSearchCard {
  const entityId = r.id.includes(":") ? r.id.slice(r.id.indexOf(":") + 1) : r.id;
  let entityKind: ResolvedSearchCard["entityKind"] = "other";
  let entry: Entry | undefined;
  let habit: Habit | undefined;
  let book: BookRecord | undefined;
  let highlight: BookHighlight | undefined;
  let aiChat: AiChatRecord | undefined;
  let contact: ContactRecord | undefined;
  let tags: string[] = [];
  let topics: string[] = [];
  let quote: string | undefined;
  let bookAuthor: string | undefined;

  if (r.action.kind === "book") {
    book = bookMap.get(r.action.payload.bookId);
    bookAuthor = book?.author;
    if (r.kind === "highlight") {
      entityKind = "highlight";
      highlight = highlightMap.get(entityId);
      quote = highlight?.selectedText || r.snippet;
    } else if (r.kind === "bookmark") {
      entityKind = "bookmark";
    } else {
      entityKind = "book";
    }
  } else if (r.action.kind === "ai_chat") {
    entityKind = "ai_chat";
    aiChat = aiChatMap.get(r.action.payload.chatId);
    tags = aiChat?.tags || [];
    topics = aiChat?.topic ? [aiChat.topic] : [];
  } else if (r.action.kind === "domain") {
    const sk = r.action.payload.sourceKind;
    const sid = r.action.payload.sourceId;
    if (sk === "task" || sk === "event" || sk === "log" || sk === "achievement") {
      entry = entryMap.get(sid);
      if (entry) {
        entityKind = "entry";
        tags = entry.tags || [];
      }
    } else if (sk === "habit") {
      habit = habitMap.get(sid);
      if (habit) entityKind = "habit";
    } else if (sk === "contact") {
      contact = contactMap.get(sid);
      if (contact) {
        entityKind = "contact";
        tags = contact.tags || [];
      }
    }
  }

  void workspace;
  const sourceLabel = r.subtitle || r.domainLabel || getViewLabel(r.viewId);
  return {
    item: r,
    entityKind,
    entityId: entry?.id || habit?.id || aiChat?.id || contact?.id || highlight?.id || book?.id || entityId,
    typeGroup: r.kind,
    typeLabel: KIND_LABELS[r.kind] || r.domainLabel,
    viewLabel: getViewLabel(r.viewId),
    title: r.title,
    excerpt: r.snippet || r.subtitle || "",
    sourceLabel,
    sourceKey: normalizeToken(sourceLabel),
    tags,
    topics,
    statusLabel: entry?.completed ? "done" : "",
    statusKey: entry?.completed ? "done" : "",
    pinned: Boolean(entry?.pinned || aiChat?.favorite || contact?.favorite),
    favorite: Boolean(entry?.favorite || aiChat?.favorite || contact?.favorite),
    completed: Boolean(entry?.completed),
    bookId: book?.id,
    bookAuthor,
    quote,
    linkedCount: 0,
    updatedAtMs: r.updatedAtMs,
    paletteSeed: r.id,
    entry,
    habit,
    book,
    highlight,
    aiChat,
    contact,
  };
}

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "that",
  "this",
  "from",
  "have",
  "your",
  "into",
  "about",
  "what",
  "when",
  "where",
  "will",
  "more",
  "some",
  "just",
  "like",
  "also",
  "than",
  "then",
  "were",
  "been",
]);

function extractWords(text: string): Set<string> {
  const words = new Set<string>();
  const matches = text.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  for (const w of matches) {
    if (!STOP_WORDS.has(w)) words.add(w);
  }
  return words;
}

export function computeSameVibeItems(
  target: ResolvedSearchCard,
  pool: ResolvedSearchCard[],
  limit = 8,
): SameVibeMatch[] {
  const targetTags = new Set(
    [...target.tags, ...target.topics].map(normalizeToken).filter(Boolean),
  );
  const targetWords = extractWords(`${target.title} ${target.excerpt}`);
  const targetListLinks = new Set(
    (target.note?.listItemLinks || [])
      .map((l) => l.listItemId)
      .filter((id): id is string => Boolean(id)),
  );
  const targetWikiLinks = new Set(target.note?.wikilinkIds || []);

  const matches: SameVibeMatch[] = [];
  for (const candidate of pool) {
    if (
      candidate.entityKind === target.entityKind &&
      candidate.entityId === target.entityId
    ) {
      continue;
    }

    let score = 0;
    let reason = "";

    // 1. Explicit direct links (highest signal)
    if (
      target.entityKind === "note" &&
      candidate.entityKind === "list_item" &&
      targetListLinks.has(candidate.entityId)
    ) {
      score += 120;
      reason = "Linked";
    } else if (
      target.entityKind === "list_item" &&
      candidate.entityKind === "note" &&
      candidate.note?.listItemLinks?.some(
        (lk) => lk.listItemId === target.entityId,
      )
    ) {
      score += 120;
      reason = "Linked";
    } else if (
      target.entityKind === "note" &&
      candidate.entityKind === "note" &&
      (targetWikiLinks.has(candidate.entityId) ||
        candidate.note?.wikilinkIds?.includes(target.entityId))
    ) {
      score += 110;
      reason = "Linked";
    } else if (
      target.bookId &&
      candidate.bookId &&
      target.bookId === candidate.bookId
    ) {
      score += 85;
      reason = "Same book";
    }

    // 2. Shared tags & topics
    if (targetTags.size > 0) {
      const candTags = new Set(
        [...candidate.tags, ...candidate.topics]
          .map(normalizeToken)
          .filter(Boolean),
      );
      let sharedCount = 0;
      let firstShared = "";
      for (const t of targetTags) {
        if (candTags.has(t)) {
          sharedCount += 1;
          if (!firstShared) firstShared = t;
        }
      }
      if (sharedCount > 0) {
        score += sharedCount * 35;
        if (!reason) reason = `#${firstShared}`;
      }
    }

    // 3. Same container (notebook, list, provider/domain)
    if (
      target.note?.notebookId &&
      candidate.note?.notebookId === target.note.notebookId
    ) {
      score += 22;
      if (!reason) reason = "Same notebook";
    } else if (
      target.listItem?.listId &&
      candidate.listItem?.listId === target.listItem.listId
    ) {
      score += 22;
      if (!reason) reason = "Same list";
    } else if (
      target.url &&
      candidate.url &&
      extractDomainLabel(target.url) &&
      extractDomainLabel(target.url) === extractDomainLabel(candidate.url)
    ) {
      score += 18;
      if (!reason) reason = extractDomainLabel(target.url);
    }

    // 4. Lexical keyword overlap
    if (targetWords.size > 0) {
      const candWords = extractWords(`${candidate.title} ${candidate.excerpt}`);
      let overlap = 0;
      for (const w of targetWords) {
        if (candWords.has(w)) overlap += 1;
      }
      if (overlap >= 2) {
        score += Math.min(overlap * 8, 40);
        if (!reason) reason = "Related topic";
      }
    }

    if (score >= 18) {
      matches.push({ card: candidate, score, reason });
    }
  }

  return matches.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function buildSuggestedSpaceLabel(
  rawQuery: string,
  filters: SearchSpaceFilters,
): string {
  const trimmed = rawQuery.trim();
  if (trimmed) return trimmed.slice(0, 28);
  if (filters.tags.length > 0) return `#${filters.tags[0]}`;
  if (filters.sources.length > 0) return filters.sources[0];
  if (filters.types.length > 0) return filters.types[0].replace("_", " ");
  if (filters.linksOnly) return "Saved Links";
  if (filters.quotesOnly) return "Quotes";
  if (filters.pinnedOnly) return "Pinned";
  return "Custom Space";
}

export function countActiveSearchFilters(filters: SearchSpaceFilters): number {
  return (
    filters.types.length +
    filters.tags.length +
    filters.statuses.length +
    filters.sources.length +
    (filters.pinnedOnly ? 1 : 0) +
    (filters.linksOnly ? 1 : 0) +
    (filters.quotesOnly ? 1 : 0)
  );
}

export function filtersMatchSpace(
  space: SavedSearchSpace,
  rawQuery: string,
  scopeMode: SearchScopeMode,
  filters: SearchSpaceFilters,
): boolean {
  if (space.scopeMode !== scopeMode) return false;
  if (normalizeToken(space.query) !== normalizeToken(rawQuery)) return false;
  const sameArr = (a: string[], b: string[]) =>
    a.length === b.length && a.every((v) => b.includes(v));
  return (
    sameArr(space.filters.types, filters.types) &&
    sameArr(space.filters.tags, filters.tags) &&
    sameArr(space.filters.statuses, filters.statuses) &&
    sameArr(space.filters.sources, filters.sources) &&
    Boolean(space.filters.pinnedOnly) === Boolean(filters.pinnedOnly) &&
    Boolean(space.filters.linksOnly) === Boolean(filters.linksOnly) &&
    Boolean(space.filters.quotesOnly) === Boolean(filters.quotesOnly)
  );
}

export function buildAnchorSuggestions(params: {
  input: string;
  workspace: KansoWorkspace;
  scopeMode: SearchScopeMode;
  existingAnchors: SearchAnchorTier[];
  availableTags: Array<{ key: string; count: number }>;
  availableSources: Array<{ key: string; label: string; count: number }>;
  availableTypes: Array<{ key: string; label: string; count: number }>;
  availableStatuses: Array<{ key: string; label: string; count: number }>;
}): SearchAnchorTier[] {
  const {
    input,
    workspace,
    scopeMode,
    existingAnchors,
    availableTags,
    availableSources,
    availableTypes,
    availableStatuses,
  } = params;

  const qRaw = input.trim();
  const q = normalizeToken(qRaw);
  const existingKeys = new Set(
    existingAnchors.map((a) => `${a.kind}:${normalizeToken(a.value)}`),
  );

  const ranked: Array<{ score: number; tier: SearchAnchorTier }> = [];
  const pushIfNew = (tier: SearchAnchorTier, score: number) => {
    const key = `${tier.kind}:${normalizeToken(tier.value)}`;
    if (existingKeys.has(key)) return;
    ranked.push({ score, tier });
  };

  const matchScore = (text: string): number => {
    const n = normalizeToken(text);
    if (!q) return 10;
    if (n === q) return 100;
    if (n.startsWith(q)) return 80;
    if (n.includes(q)) return 55;
    return 0;
  };

  // Notebooks
  for (const nb of workspace.noteNotebooks || []) {
    const s = matchScore(nb.name);
    if (s > 0) {
      pushIfNew(
        {
          id: `nb:${nb.id}`,
          kind: "notebook",
          value: nb.id,
          label: nb.name,
          subtitle: "Notebook",
        },
        s + 14,
      );
    }
  }

  // Lists
  for (const list of workspace.lists || []) {
    const s = matchScore(list.title);
    if (s > 0) {
      pushIfNew(
        {
          id: `list:${list.id}`,
          kind: "list",
          value: list.id,
          label: list.title,
          subtitle:
            list.listType === "bookmark"
              ? "Bookmarks"
              : list.listType === "reference"
                ? "Reference list"
                : "List",
        },
        s + 13,
      );
    }
  }

  // Tags
  const tagNeedle = q.startsWith("#") ? q.slice(1) : q;
  for (const t of availableTags) {
    const tn = normalizeToken(t.key);
    let s = 0;
    if (!tagNeedle) s = 6;
    else if (tn === tagNeedle) s = 96;
    else if (tn.startsWith(tagNeedle)) s = 76;
    else if (tn.includes(tagNeedle)) s = 50;
    if (s > 0) {
      pushIfNew(
        {
          id: `tag:${t.key}`,
          kind: "tag",
          value: t.key,
          label: `#${t.key}`,
          subtitle: `${t.count} items`,
        },
        s + (q.startsWith("#") ? 20 : 8),
      );
    }
  }

  // Types
  for (const tp of availableTypes) {
    const s = matchScore(tp.label);
    if (s > 0) {
      pushIfNew(
        {
          id: `type:${tp.key}`,
          kind: "type",
          value: tp.key,
          label: tp.label,
          subtitle: `Type · ${tp.count}`,
        },
        s + 6,
      );
    }
  }

  // Sources / Domains
  for (const src of availableSources) {
    const s = matchScore(src.label);
    if (s > 0) {
      pushIfNew(
        {
          id: `src:${src.key}`,
          kind: "source",
          value: src.key,
          label: src.label,
          subtitle: "Source",
        },
        s + 5,
      );
    }
  }

  // Statuses
  for (const st of availableStatuses) {
    const s = matchScore(st.label);
    if (s > 0) {
      pushIfNew(
        {
          id: `status:${st.key}`,
          kind: "status",
          value: st.key,
          label: st.label.replace("-", " "),
          subtitle: "Status",
        },
        s + 4,
      );
    }
  }

  // Quick flags
  const quickFlags: Array<{ value: string; label: string }> = [
    { value: "pinned", label: "Pinned" },
    { value: "links", label: "Has link" },
    ...(scopeMode === "all"
      ? [{ value: "quotes", label: "Book quotes" }]
      : []),
  ];
  for (const f of quickFlags) {
    const s = matchScore(f.label);
    if (s > 0) {
      pushIfNew(
        {
          id: `flag:${f.value}`,
          kind: "flag",
          value: f.value,
          label: f.label,
          subtitle: "Filter",
        },
        s + 2,
      );
    }
  }

  ranked.sort((a, b) => b.score - a.score);
  const top = ranked.slice(0, 7).map((r) => r.tier);

  // Always offer literal text scope anchor when user has typed text
  if (qRaw.length > 0) {
    const literalTier: SearchAnchorTier = {
      id: `text:${q}`,
      kind: "text",
      value: qRaw,
      label: qRaw,
      subtitle: "Keep as text filter",
    };
    const hasExactMatch = ranked.length > 0 && ranked[0].score >= 100;
    if (!existingKeys.has(`text:${q}`)) {
      if (hasExactMatch) {
        top.push(literalTier);
      } else {
        top.unshift(literalTier);
      }
    }
  }

  return top.slice(0, 8);
}
