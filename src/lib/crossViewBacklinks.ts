import type {
  ContactBodyRecord,
  Entry,
  EntryType,
  KansoWorkspace,
  ListItemBodyRecord,
  NoteBodyRecord,
  ViewId,
} from "../types";
import { extractWikiLinks, stripHtmlToText } from "../utils/noteMarkdown";

export type CrossViewSourceKind =
  | "task"
  | "event"
  | "log"
  | "achievement"
  | "list_item"
  | "contact"
  | "contact_circle"
  | "book"
  | "bookmark"
  | "highlight"
  | "library_folder"
  | "finance"
  | "finance_account"
  | "finance_subscription"
  | "stream"
  | "stream_folder"
  | "stream_preset"
  | "audio"
  | "audio_playlist"
  | "audio_mix_preset"
  | "language"
  | "language_deck"
  | "language_profile"
  | "habit"
  | "scratchpad"
  | "focus_tab"
  | "ai_chat"
  | "ai_folder"
  | "dossier_bio"
  | "dossier_resume"
  | "level_up_resource"
  | "level_up_skill";

export interface CrossViewBacklink {
  id: string;
  sourceKind: CrossViewSourceKind;
  sourceKindLabel: string;
  sourceId: string;
  title: string;
  subtitle?: string;
  snippet: string;
  viewId: ViewId;
  listId?: string;
  bookId?: string;
  unitIndex?: number;
  languageId?: string;
  entryType?: EntryType;
}

export const DOMAIN_JUMP_EVENT = "kanso:jump-domain-item";

export interface DomainJumpPayload {
  sourceKind: CrossViewSourceKind;
  sourceId: string;
  viewId: ViewId;
  listId?: string;
  bookId?: string;
  unitIndex?: number;
  languageId?: string;
  subView?: string;
  tabId?: string | null;
  folderId?: string | null;
  dateKey?: string;
  highlightOnly?: boolean;
  resumeVariant?: "v1" | "v2";
}

let pendingDomainJump: DomainJumpPayload | null = null;

export function emitDomainJump(payload: DomainJumpPayload): void {
  pendingDomainJump = payload;
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<DomainJumpPayload>(DOMAIN_JUMP_EVENT, { detail: payload }),
    );
  }
}

export function consumePendingDomainJump(
  viewId: ViewId,
): DomainJumpPayload | null {
  if (!pendingDomainJump || pendingDomainJump.viewId !== viewId) {
    return null;
  }
  const hit = pendingDomainJump;
  pendingDomainJump = null;
  return hit;
}

function buildBacklinkSnippet(
  rawHtml: string,
  hitTitle: string,
  fallbackPreview = "",
): string {
  const plain = rawHtml ? stripHtmlToText(rawHtml) : fallbackPreview;
  if (!plain) return "";
  const needle = `[[${hitTitle}]]`;
  const idx = plain.toLowerCase().indexOf(needle.toLowerCase());
  if (idx >= 0) {
    const start = Math.max(0, idx - 44);
    const end = Math.min(plain.length, idx + needle.length + 68);
    return `${start > 0 ? "…" : ""}${plain.slice(start, end).trim()}${
      end < plain.length ? "…" : ""
    }`;
  }
  if (plain.length > 140 && !plain.endsWith("…")) {
    return `${plain.slice(0, 140)}…`;
  }
  return plain;
}

function findMatchingWikiLinkTitle(
  rawHtml: string,
  targetId: string,
  targetTitleLower: string,
  targetTitleFallback: string,
): string | null {
  if (!rawHtml) return null;
  const refs = extractWikiLinks(rawHtml);
  const hit = refs.find(
    (ref) =>
      ref.targetId === targetId ||
      (targetTitleLower.length > 0 &&
        ref.title.trim().toLowerCase() === targetTitleLower),
  );
  if (!hit) return null;
  return hit.title || targetTitleFallback;
}

export function computeCrossViewBacklinks(params: {
  targetNote: Pick<Entry, "id" | "title">;
  workspace: KansoWorkspace;
  entryBodyMap?: Map<string, NoteBodyRecord>;
  listItemBodyMap?: Map<string, ListItemBodyRecord>;
  contactBodyMap?: Map<string, ContactBodyRecord>;
}): CrossViewBacklink[] {
  const {
    targetNote,
    workspace,
    entryBodyMap,
    listItemBodyMap,
    contactBodyMap,
  } = params;
  const targetId = targetNote.id;
  const targetTitle = targetNote.title || "Untitled Note";
  const targetTitleLower = targetTitle.trim().toLowerCase();
  const results: CrossViewBacklink[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (item: CrossViewBacklink) => {
    const key = `${item.sourceKind}:${item.sourceId}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push(item);
  };

  // 1. Non-Note Entries (tasks, events, logs, timeblocks, achievements)
  for (const entry of workspace.entries) {
    if (entry.type === "note") continue;
    const rawBody =
      entryBodyMap?.get(entry.id)?.content ?? entry.content ?? "";

    let hitTitle: string | null = null;
    if (
      entry.wikilinkIds !== undefined ||
      entry.wikilinkTitles !== undefined
    ) {
      if (entry.wikilinkIds?.includes(targetId)) {
        hitTitle = targetTitle;
      } else if (
        targetTitleLower.length > 0 &&
        entry.wikilinkTitles?.some(
          (t) => t.trim().toLowerCase() === targetTitleLower,
        )
      ) {
        hitTitle =
          entry.wikilinkTitles.find(
            (t) => t.trim().toLowerCase() === targetTitleLower,
          ) || targetTitle;
      }
    }
    if (!hitTitle && rawBody) {
      hitTitle = findMatchingWikiLinkTitle(
        rawBody,
        targetId,
        targetTitleLower,
        targetTitle,
      );
    }
    if (!hitTitle) continue;

    let sourceKind: CrossViewSourceKind = "log";
    let sourceKindLabel = entry.type === "timeblock" ? "Timeblock" : "Log";
    let viewId: ViewId = "timeline";

    if (entry.isAchievement) {
      sourceKind = "achievement";
      sourceKindLabel = "Achievement";
      viewId = "achievements";
    } else if (entry.type === "event") {
      sourceKind = "event";
      sourceKindLabel = "Event";
      viewId = "events";
    } else if (entry.type === "task") {
      sourceKind = "task";
      sourceKindLabel = "Task";
      viewId = entry.focusBucket ? "focus" : "timeline";
    }

    pushUnique({
      id: `entry:${entry.id}`,
      sourceKind,
      sourceKindLabel,
      sourceId: entry.id,
      title: entry.title || `Untitled ${sourceKindLabel}`,
      subtitle: entry.scheduledAt
        ? entry.scheduledAt.slice(0, 10)
        : undefined,
      snippet: buildBacklinkSnippet(
        rawBody,
        hitTitle,
        entry.contentPreview || "",
      ),
      viewId,
      entryType: entry.type,
    });
  }

  // 2. List Items
  const listTitleById = new Map(
    workspace.lists.map((l) => [l.id, l.title || "List"]),
  );
  for (const item of workspace.listItems) {
    const rawBody =
      listItemBodyMap?.get(item.id)?.content ?? item.content ?? "";
    const hitTitle = findMatchingWikiLinkTitle(
      rawBody,
      targetId,
      targetTitleLower,
      targetTitle,
    );
    if (!hitTitle) continue;
    pushUnique({
      id: `list_item:${item.id}`,
      sourceKind: "list_item",
      sourceKindLabel: "List Item",
      sourceId: item.id,
      title: item.title || "Untitled Item",
      subtitle: listTitleById.get(item.listId) || "Lists",
      snippet: buildBacklinkSnippet(
        rawBody,
        hitTitle,
        item.contentPreview || "",
      ),
      viewId: "lists",
      listId: item.listId,
    });
  }

  // 3. Contacts (Bio & Memories)
  for (const contact of workspace.contacts ?? []) {
    const rawBio =
      contactBodyMap?.get(contact.id)?.bioHtml ?? contact.bioHtml ?? "";
    const hitTitle = findMatchingWikiLinkTitle(
      rawBio,
      targetId,
      targetTitleLower,
      targetTitle,
    );
    if (!hitTitle) continue;
    const fullName = `${contact.firstName || ""} ${contact.lastName || ""}`.trim();
    pushUnique({
      id: `contact:${contact.id}`,
      sourceKind: "contact",
      sourceKindLabel: "Contact",
      sourceId: contact.id,
      title: fullName || contact.nickname || "Unnamed Contact",
      subtitle: contact.company || contact.jobTitle || undefined,
      snippet: buildBacklinkSnippet(
        rawBio,
        hitTitle,
        contact.bioPreview || "",
      ),
      viewId: "contacts",
    });
  }

  // 4. Library Books (Synopsis / Reading Notes)
  const bookById = new Map(workspace.books.map((b) => [b.id, b]));
  for (const book of workspace.books) {
    const descHit = findMatchingWikiLinkTitle(
      book.description || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    const notesHit = findMatchingWikiLinkTitle(
      book.readingNotes || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    const hitTitle = descHit || notesHit;
    if (!hitTitle) continue;
    const matchedHtml = descHit
      ? book.description || ""
      : book.readingNotes || "";
    pushUnique({
      id: `book:${book.id}`,
      sourceKind: "book",
      sourceKindLabel: "Book",
      sourceId: book.id,
      title: book.title || "Untitled Book",
      subtitle: book.author || undefined,
      snippet: buildBacklinkSnippet(matchedHtml, hitTitle),
      viewId: "library",
      bookId: book.id,
      unitIndex: book.currentLocation?.unitIndex ?? 0,
    });
  }

  // 5. Book Highlights (Highlight Reflections)
  for (const highlight of workspace.bookHighlights ?? []) {
    const hitTitle = findMatchingWikiLinkTitle(
      highlight.note || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    if (!hitTitle) continue;
    const book = bookById.get(highlight.bookId);
    const excerpt = (highlight.selectedText || "").trim();
    pushUnique({
      id: `highlight:${highlight.id}`,
      sourceKind: "highlight",
      sourceKindLabel: "Highlight",
      sourceId: highlight.id,
      title: book?.title || "Book Highlight",
      subtitle:
        excerpt.length > 56 ? `“${excerpt.slice(0, 55)}…”` : excerpt ? `“${excerpt}”` : undefined,
      snippet: buildBacklinkSnippet(highlight.note || "", hitTitle),
      viewId: "library",
      bookId: highlight.bookId,
      unitIndex: highlight.unitIndex,
    });
  }

  // 6. Finance Transactions
  for (const tx of workspace.financeTransactions ?? []) {
    const hitTitle = findMatchingWikiLinkTitle(
      tx.note || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    if (!hitTitle) continue;
    pushUnique({
      id: `finance:${tx.id}`,
      sourceKind: "finance",
      sourceKindLabel: "Finance",
      sourceId: tx.id,
      title: tx.merchant?.trim() || `${tx.type} · ${tx.amount} ${tx.currency}`,
      subtitle: `${tx.dateKey} · ${tx.amount} ${tx.currency}`,
      snippet: buildBacklinkSnippet(tx.note || "", hitTitle),
      viewId: "finance",
    });
  }

  // 7. Streamer Items
  for (const stream of workspace.streams ?? []) {
    const notesHit = findMatchingWikiLinkTitle(
      stream.notes || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    const affHit = findMatchingWikiLinkTitle(
      stream.affirmations || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    const hitTitle = notesHit || affHit;
    if (!hitTitle) continue;
    pushUnique({
      id: `stream:${stream.id}`,
      sourceKind: "stream",
      sourceKindLabel: "Streamer",
      sourceId: stream.id,
      title: stream.customLabel || stream.title || "Saved Stream",
      subtitle: stream.channel || undefined,
      snippet: buildBacklinkSnippet(
        notesHit ? stream.notes || "" : stream.affirmations || "",
        hitTitle,
      ),
      viewId: "streamer",
    });
  }

  // 8. Audio Tracks
  for (const track of workspace.audioTracks ?? []) {
    const hitTitle = findMatchingWikiLinkTitle(
      track.notes || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    if (!hitTitle) continue;
    pushUnique({
      id: `audio:${track.id}`,
      sourceKind: "audio",
      sourceKindLabel: "Audio",
      sourceId: track.id,
      title: track.title || track.fileName || "Audio Track",
      subtitle: track.artist || undefined,
      snippet: buildBacklinkSnippet(track.notes || "", hitTitle),
      viewId: "audio",
    });
  }

  // 9. Language Items (Usage/Nuance notes & Roots/Etymology)
  for (const item of workspace.languageItems ?? []) {
    const nuanceHit = findMatchingWikiLinkTitle(
      item.nuanceNotes || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    const rootsHit = findMatchingWikiLinkTitle(
      item.rootsAndEtymology || "",
      targetId,
      targetTitleLower,
      targetTitle,
    );
    const hitTitle = nuanceHit || rootsHit;
    if (!hitTitle) continue;
    pushUnique({
      id: `language:${item.id}`,
      sourceKind: "language",
      sourceKindLabel: "Language",
      sourceId: item.id,
      title: item.term || item.meaning || "Language Item",
      subtitle: item.meaning || undefined,
      snippet: buildBacklinkSnippet(
        nuanceHit ? item.nuanceNotes || "" : item.rootsAndEtymology || "",
        hitTitle,
      ),
      viewId: "languages",
      languageId: item.languageId,
    });
  }

  return results;
}

function findContactMentionSnippet(
  rawHtml: string,
  contactId: string,
  matchTerms: string[],
  fallbackPreview = "",
): string | null {
  const refs = rawHtml ? extractWikiLinks(rawHtml) : [];
  const wikiHit = refs.find(
    (ref) =>
      ref.targetId === contactId ||
      matchTerms.some((term) => ref.title.trim().toLowerCase() === term),
  );
  if (wikiHit) {
    return buildBacklinkSnippet(
      rawHtml,
      wikiHit.title,
      fallbackPreview,
    );
  }

  const plain = rawHtml ? stripHtmlToText(rawHtml) : fallbackPreview;
  if (!plain) return null;
  const lower = plain.toLowerCase();
  for (const term of matchTerms) {
    if (term.length < 4) continue;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const m = new RegExp(`(^|[^a-z0-9])${escaped}([^a-z0-9]|$)`, "i").exec(
      lower,
    );
    if (m) {
      const idx = m.index + (m[1]?.length ?? 0);
      const start = Math.max(0, idx - 44);
      const end = Math.min(plain.length, idx + term.length + 68);
      return `${start > 0 ? "…" : ""}${plain.slice(start, end).trim()}${
        end < plain.length ? "…" : ""
      }`;
    }
  }
  return null;
}

export function computeContactCrossViewBacklinks(params: {
  contact: {
    id: string;
    firstName: string;
    lastName: string;
    nickname?: string;
  };
  workspace: KansoWorkspace;
  entryBodyMap?: Map<string, NoteBodyRecord>;
  listItemBodyMap?: Map<string, ListItemBodyRecord>;
  contactBodyMap?: Map<string, ContactBodyRecord>;
}): CrossViewBacklink[] {
  const { contact, workspace, entryBodyMap, listItemBodyMap, contactBodyMap } =
    params;

  const fullName = `${contact.firstName || ""} ${contact.lastName || ""}`
    .trim()
    .toLowerCase();
  const nickname = (contact.nickname || "").trim().toLowerCase();
  const matchTerms = Array.from(
    new Set([fullName, nickname].filter((t) => t.length >= 2)),
  );
  if (matchTerms.length === 0) return [];

  const results: CrossViewBacklink[] = [];
  const seenKeys = new Set<string>();
  const pushUnique = (item: CrossViewBacklink) => {
    const key = `${item.sourceKind}:${item.sourceId}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push(item);
  };

  // 1. Entries (Notes, Tasks, Events, Logs, Timeblocks, Achievements)
  for (const entry of workspace.entries) {
    const rawBody =
      entryBodyMap?.get(entry.id)?.content ?? entry.content ?? "";
    const titleLower = (entry.title || "").trim().toLowerCase();
    const titleMatch = matchTerms.some(
      (term) => term.length >= 4 && titleLower.includes(term),
    );
    const snippet =
      findContactMentionSnippet(
        rawBody,
        contact.id,
        matchTerms,
        entry.contentPreview || "",
      ) ??
      (titleMatch
        ? stripHtmlToText(rawBody || entry.contentPreview || "").slice(0, 140)
        : null);

    if (snippet === null) continue;

    let sourceKind: CrossViewSourceKind = "log";
    let sourceKindLabel =
      entry.type === "note"
        ? "Note"
        : entry.type === "timeblock"
          ? "Timeblock"
          : "Log";
    let viewId: ViewId = entry.type === "note" ? "notes" : "timeline";

    if (entry.isAchievement) {
      sourceKind = "achievement";
      sourceKindLabel = "Achievement";
      viewId = "achievements";
    } else if (entry.type === "event") {
      sourceKind = "event";
      sourceKindLabel = "Event";
      viewId = "events";
    } else if (entry.type === "task") {
      sourceKind = "task";
      sourceKindLabel = "Task";
      viewId = entry.focusBucket ? "focus" : "timeline";
    }

    pushUnique({
      id: `entry:${entry.id}`,
      sourceKind,
      sourceKindLabel,
      sourceId: entry.id,
      title: entry.title || `Untitled ${sourceKindLabel}`,
      subtitle: entry.scheduledAt
        ? entry.scheduledAt.slice(0, 10)
        : undefined,
      snippet,
      viewId,
      entryType: entry.type,
    });
  }

  // 2. List Items
  const listTitleById = new Map(
    workspace.lists.map((l) => [l.id, l.title || "List"]),
  );
  for (const item of workspace.listItems) {
    const rawBody =
      listItemBodyMap?.get(item.id)?.content ?? item.content ?? "";
    const titleMatch = matchTerms.some(
      (t) => t.length >= 4 && (item.title || "").toLowerCase().includes(t),
    );
    const snippet =
      findContactMentionSnippet(
        rawBody,
        contact.id,
        matchTerms,
        item.contentPreview || "",
      ) ?? (titleMatch ? stripHtmlToText(rawBody || item.contentPreview || "").slice(0, 140) : null);
    if (snippet === null) continue;
    pushUnique({
      id: `list_item:${item.id}`,
      sourceKind: "list_item",
      sourceKindLabel: "List Item",
      sourceId: item.id,
      title: item.title || "Untitled Item",
      subtitle: listTitleById.get(item.listId) || "Lists",
      snippet,
      viewId: "lists",
      listId: item.listId,
    });
  }

  // 3. Other Contacts (Bios)
  for (const other of workspace.contacts ?? []) {
    if (other.id === contact.id) continue;
    const rawBio =
      contactBodyMap?.get(other.id)?.bioHtml ?? other.bioHtml ?? "";
    const snippet = findContactMentionSnippet(
      rawBio,
      contact.id,
      matchTerms,
      other.bioPreview || "",
    );
    if (snippet === null) continue;
    const otherName =
      `${other.firstName || ""} ${other.lastName || ""}`.trim() ||
      other.nickname ||
      "Unnamed Contact";
    pushUnique({
      id: `contact:${other.id}`,
      sourceKind: "contact",
      sourceKindLabel: "Contact",
      sourceId: other.id,
      title: otherName,
      subtitle: other.company || other.jobTitle || undefined,
      snippet,
      viewId: "contacts",
    });
  }

  // 4. Library Books & Highlights
  const bookById = new Map(workspace.books.map((b) => [b.id, b]));
  for (const book of workspace.books) {
    const snippet =
      findContactMentionSnippet(book.readingNotes || "", contact.id, matchTerms) ??
      findContactMentionSnippet(book.description || "", contact.id, matchTerms);
    if (snippet === null) continue;
    pushUnique({
      id: `book:${book.id}`,
      sourceKind: "book",
      sourceKindLabel: "Book",
      sourceId: book.id,
      title: book.title || "Untitled Book",
      subtitle: book.author || undefined,
      snippet,
      viewId: "library",
      bookId: book.id,
      unitIndex: book.currentLocation?.unitIndex ?? 0,
    });
  }

  for (const highlight of workspace.bookHighlights ?? []) {
    const snippet = findContactMentionSnippet(
      highlight.note || "",
      contact.id,
      matchTerms,
    );
    if (snippet === null) continue;
    const book = bookById.get(highlight.bookId);
    pushUnique({
      id: `highlight:${highlight.id}`,
      sourceKind: "highlight",
      sourceKindLabel: "Highlight",
      sourceId: highlight.id,
      title: book?.title || "Book Highlight",
      subtitle: highlight.selectedText
        ? `“${highlight.selectedText.slice(0, 50)}”`
        : undefined,
      snippet,
      viewId: "library",
      bookId: highlight.bookId,
      unitIndex: highlight.unitIndex,
    });
  }

  // 5. Finance Transactions
  for (const tx of workspace.financeTransactions ?? []) {
    const snippet = findContactMentionSnippet(
      tx.note || "",
      contact.id,
      matchTerms,
    );
    if (snippet === null) continue;
    pushUnique({
      id: `finance:${tx.id}`,
      sourceKind: "finance",
      sourceKindLabel: "Finance",
      sourceId: tx.id,
      title: tx.merchant?.trim() || `${tx.type} · ${tx.amount} ${tx.currency}`,
      subtitle: `${tx.dateKey} · ${tx.amount} ${tx.currency}`,
      snippet,
      viewId: "finance",
    });
  }

  return results;
}
