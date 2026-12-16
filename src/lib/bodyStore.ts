import { useEffect, useState } from "react";
import type {
  AiChatBodyRecord,
  ContactBodyRecord,
  ContactRecord,
  Entry,
  EntryType,
  ListItem,
  ListItemBodyRecord,
  NoteBodyRecord,
} from "../types";
import {
  extractWikiLinks,
  countWords,
  stripHtmlToText,
} from "../utils/noteMarkdown";
import {
  AI_VAULT_BODY_CHANGE_EVENT,
  aiVaultDb,
  CONTACT_BODY_CHANGE_EVENT,
  CONTACT_PHOTO_WIRE_PREFIX,
  contactBodiesDb,
  contactPhotoDb,
  LIST_ITEM_BODY_CHANGE_EVENT,
  listItemBodiesDb,
  NOTE_BODY_CHANGE_EVENT,
  NOTE_IMAGE_URI_PREFIX,
  noteBodiesDb,
  noteImageDb,
  type StoredContactPhoto,
  type StoredNoteImage,
} from "./db";

export const LONG_ENTRY_CONTENT_THRESHOLD = 2000;
export const SYNC_BODY_DIRTY_EVENT = "kanso:sync-body-dirty";

export type SyncDirtyKind = "note" | "listItem" | "image" | "ai" | "contact";

export function emitSyncBodyDirty(kind: SyncDirtyKind, id = ""): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(SYNC_BODY_DIRTY_EVENT, { detail: { kind, id } }),
    );
  }
}

export function shouldExternalizeEntryBody(
  type: EntryType,
  content: string | undefined | null,
): boolean {
  if (type === "note") return true;
  return typeof content === "string" && content.length > LONG_ENTRY_CONTENT_THRESHOLD;
}

export function shouldExternalizeListItemBody(
  content: string | undefined | null,
): boolean {
  return typeof content === "string" && content.length > 0;
}

export function shouldExternalizeContactBio(
  bioHtml: string | undefined | null,
): boolean {
  return typeof bioHtml === "string" && bioHtml.length > 0;
}

export function buildContentPreview(plainText: string, maxChars = 200): string {
  const trimmed = plainText.trim();
  if (!trimmed) return "";
  if (trimmed.length <= maxChars) return trimmed;
  return `${trimmed.slice(0, maxChars - 1).trimEnd()}…`;
}

export interface EntryDerivedFields {
  contentPreview: string;
  wordCount: number;
  wikilinkIds: string[];
  wikilinkTitles: string[];
  searchText: string;
}

export function computeEntryDerivedFields(content: string): EntryDerivedFields {
  const html = content || "";
  const searchText = stripHtmlToText(html);
  const contentPreview = buildContentPreview(searchText, 200);
  const wordCount = searchText ? countWords(html) : 0;
  const refs = extractWikiLinks(html);
  const idSet = new Set<string>();
  const titleSet = new Set<string>();
  const wikilinkIds: string[] = [];
  const wikilinkTitles: string[] = [];

  for (const ref of refs) {
    const cleanId = (ref.targetId || "").trim();
    if (cleanId && !idSet.has(cleanId)) {
      idSet.add(cleanId);
      wikilinkIds.push(cleanId);
    }
    const cleanTitle = (ref.title || "").trim();
    const titleKey = cleanTitle.toLowerCase();
    if (cleanTitle && !titleSet.has(titleKey)) {
      titleSet.add(titleKey);
      wikilinkTitles.push(cleanTitle);
    }
  }

  return {
    contentPreview,
    wordCount,
    wikilinkIds,
    wikilinkTitles,
    searchText,
  };
}

export interface ListItemDerivedFields {
  contentPreview: string;
  wordCount: number;
  searchText: string;
}

export function computeListItemDerivedFields(
  content: string,
): ListItemDerivedFields {
  const html = content || "";
  const searchText = stripHtmlToText(html);
  return {
    contentPreview: buildContentPreview(searchText, 200),
    wordCount: searchText ? countWords(html) : 0,
    searchText,
  };
}

export interface ContactBioDerivedFields {
  bioPreview: string;
  bioWordCount: number;
  searchText: string;
}

export function computeContactBioDerivedFields(
  bioHtml: string,
): ContactBioDerivedFields {
  const html = bioHtml || "";
  const searchText = stripHtmlToText(html);
  return {
    bioPreview: buildContentPreview(searchText, 220),
    bioWordCount: searchText ? countWords(html) : 0,
    searchText,
  };
}

export function extractReferencedNoteImageIds(html: string): string[] {
  if (!html || !html.includes(NOTE_IMAGE_URI_PREFIX)) return [];
  const ids = new Set<string>();
  const escaped = NOTE_IMAGE_URI_PREFIX.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`${escaped}([a-zA-Z0-9_-]+)`, "g");
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    if (match[1]) ids.add(match[1]);
  }
  return Array.from(ids);
}

// ============================================================================
// In-Memory LRU Caches (zero-flash tab switching)
// ============================================================================

class LruCache<T> {
  private map = new Map<string, T>();
  constructor(private readonly maxEntries: number) {}

  get(key: string): T | undefined {
    if (!this.map.has(key)) return undefined;
    const val = this.map.get(key)!;
    this.map.delete(key);
    this.map.set(key, val);
    return val;
  }

  has(key: string): boolean {
    return this.map.has(key);
  }

  set(key: string, val: T): void {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxEntries) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, val);
  }

  delete(key: string): void {
    this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }
}

const noteBodyCache = new LruCache<string>(50);
const listItemBodyCache = new LruCache<string>(40);
const contactBodyCache = new LruCache<string>(40);
const aiChatBodyCache = new LruCache<AiChatBodyRecord>(20);

export function getCachedNoteBody(noteId: string): string | undefined {
  return noteBodyCache.get(noteId);
}

export function setCachedNoteBody(noteId: string, content: string): void {
  if (!noteId) return;
  noteBodyCache.set(noteId, content);
}

export function deleteCachedNoteBody(noteId: string): void {
  noteBodyCache.delete(noteId);
}

export function getCachedListItemBody(itemId: string): string | undefined {
  return listItemBodyCache.get(itemId);
}

export function setCachedListItemBody(itemId: string, content: string): void {
  if (!itemId) return;
  listItemBodyCache.set(itemId, content);
}

export function deleteCachedListItemBody(itemId: string): void {
  listItemBodyCache.delete(itemId);
}

export function getCachedContactBody(contactId: string): string | undefined {
  return contactBodyCache.get(contactId);
}

export function setCachedContactBody(contactId: string, bioHtml: string): void {
  if (!contactId) return;
  contactBodyCache.set(contactId, bioHtml);
}

export function deleteCachedContactBody(contactId: string): void {
  contactBodyCache.delete(contactId);
}

export function getCachedAiChatBody(
  chatId: string,
): AiChatBodyRecord | undefined {
  return aiChatBodyCache.get(chatId);
}

export function setCachedAiChatBody(record: AiChatBodyRecord): void {
  if (!record?.chatId) return;
  aiChatBodyCache.set(record.chatId, record);
}

export function clearAllBodyCaches(): void {
  noteBodyCache.clear();
  listItemBodyCache.clear();
  contactBodyCache.clear();
  aiChatBodyCache.clear();
}

// ============================================================================
// Sync/Async Body Resolvers & Writers
// ============================================================================

export function getEffectiveEntryContent(
  entry: Pick<Entry, "id" | "content" | "bodyExternalized"> | null | undefined,
): string {
  if (!entry) return "";
  if (entry.content) return entry.content;
  if (entry.bodyExternalized) {
    return noteBodyCache.get(entry.id) ?? "";
  }
  return "";
}

export function getEffectiveListItemContent(
  item: Pick<ListItem, "id" | "content" | "bodyExternalized"> | null | undefined,
): string {
  if (!item) return "";
  if (item.content) return item.content;
  if (item.bodyExternalized) {
    return listItemBodyCache.get(item.id) ?? "";
  }
  return "";
}

export function getEffectiveContactBio(
  contact: Pick<ContactRecord, "id" | "bioHtml" | "bodyExternalized"> | null | undefined,
): string {
  if (!contact) return "";
  if (contact.bioHtml) return contact.bioHtml;
  if (contact.bodyExternalized) {
    return contactBodyCache.get(contact.id) ?? "";
  }
  return "";
}

export async function resolveEntryContent(
  entry: Pick<Entry, "id" | "content" | "bodyExternalized"> | null | undefined,
): Promise<string> {
  if (!entry) return "";
  if (!entry.bodyExternalized) {
    const inline = entry.content || "";
    if (inline) noteBodyCache.set(entry.id, inline);
    return inline;
  }
  const cached = noteBodyCache.get(entry.id);
  if (cached !== undefined) return cached;
  const rec = await noteBodiesDb.getBody(entry.id);
  const resolved = rec?.content ?? entry.content ?? "";
  noteBodyCache.set(entry.id, resolved);
  return resolved;
}

export async function resolveListItemContent(
  item: Pick<ListItem, "id" | "content" | "bodyExternalized"> | null | undefined,
): Promise<string> {
  if (!item) return "";
  if (!item.bodyExternalized) {
    const inline = item.content || "";
    if (inline) listItemBodyCache.set(item.id, inline);
    return inline;
  }
  const cached = listItemBodyCache.get(item.id);
  if (cached !== undefined) return cached;
  const rec = await listItemBodiesDb.getBody(item.id);
  const resolved = rec?.content ?? item.content ?? "";
  listItemBodyCache.set(item.id, resolved);
  return resolved;
}

export async function resolveContactBio(
  contact: Pick<ContactRecord, "id" | "bioHtml" | "bodyExternalized"> | null | undefined,
): Promise<string> {
  if (!contact) return "";
  if (!contact.bodyExternalized) {
    const inline = contact.bioHtml || "";
    if (inline) contactBodyCache.set(contact.id, inline);
    return inline;
  }
  const cached = contactBodyCache.get(contact.id);
  if (cached !== undefined) return cached;
  const rec = await contactBodiesDb.getBody(contact.id);
  const resolved = rec?.bioHtml ?? contact.bioHtml ?? "";
  contactBodyCache.set(contact.id, resolved);
  return resolved;
}

export async function saveNoteBody(
  noteId: string,
  content: string,
  updatedAt = new Date().toISOString(),
  markDirty = true,
): Promise<void> {
  if (!noteId) return;
  noteBodyCache.set(noteId, content);
  await noteBodiesDb.saveBody({
    noteId,
    content,
    searchText: stripHtmlToText(content),
    updatedAt,
  });
  if (markDirty) {
    emitSyncBodyDirty("note", noteId);
  }
}

export async function saveListItemBody(
  itemId: string,
  content: string,
  updatedAt = new Date().toISOString(),
  markDirty = true,
): Promise<void> {
  if (!itemId) return;
  listItemBodyCache.set(itemId, content);
  await listItemBodiesDb.saveBody({
    itemId,
    content,
    searchText: stripHtmlToText(content),
    updatedAt,
  });
  if (markDirty) {
    emitSyncBodyDirty("listItem", itemId);
  }
}

export async function saveContactBody(
  contactId: string,
  bioHtml: string,
  updatedAt = new Date().toISOString(),
  markDirty = true,
): Promise<void> {
  if (!contactId) return;
  contactBodyCache.set(contactId, bioHtml);
  await contactBodiesDb.saveBody({
    contactId,
    bioHtml,
    searchText: stripHtmlToText(bioHtml),
    updatedAt,
  });
  if (markDirty) {
    emitSyncBodyDirty("contact", contactId);
  }
}

export async function ensureAllNoteBodiesLoaded(): Promise<
  Map<string, NoteBodyRecord>
> {
  const all = await noteBodiesDb.getAllBodies();
  const map = new Map<string, NoteBodyRecord>();
  for (const rec of all) {
    if (rec?.noteId) {
      map.set(rec.noteId, rec);
    }
  }
  return map;
}

export async function ensureAllListItemBodiesLoaded(): Promise<
  Map<string, ListItemBodyRecord>
> {
  const all = await listItemBodiesDb.getAllBodies();
  const map = new Map<string, ListItemBodyRecord>();
  for (const rec of all) {
    if (rec?.itemId) {
      map.set(rec.itemId, rec);
    }
  }
  return map;
}

export async function ensureAllContactBodiesLoaded(): Promise<
  Map<string, ContactBodyRecord>
> {
  const all = await contactBodiesDb.getAllBodies();
  const map = new Map<string, ContactBodyRecord>();
  for (const rec of all) {
    if (rec?.contactId) {
      map.set(rec.contactId, rec);
    }
  }
  return map;
}

// ============================================================================
// Migration & Pulled-Payload Application
// ============================================================================

export async function migrateInlineBodiesToIndexedDb(params: {
  entries: Entry[];
  listItems: ListItem[];
  contacts?: ContactRecord[];
}): Promise<{
  entries: Entry[];
  listItems: ListItem[];
  contacts: ContactRecord[];
  changed: boolean;
}> {
  const noteBodiesToSave: NoteBodyRecord[] = [];
  const listBodiesToSave: ListItemBodyRecord[] = [];
  const contactBodiesToSave: ContactBodyRecord[] = [];
  let changed = false;

  const existingNoteBodiesMap = new Map<string, NoteBodyRecord>();
  const existingListBodiesMap = new Map<string, ListItemBodyRecord>();
  const existingContactBodiesMap = new Map<string, ContactBodyRecord>();
  const inputContacts = Array.isArray(params.contacts) ? params.contacts : [];

  const needsNoteCheck = params.entries.some(
    (e) =>
      shouldExternalizeEntryBody(e.type, e.content) &&
      (!e.bodyExternalized ||
        (e.content && e.content.length > 0) ||
        e.contentPreview === undefined ||
        e.wordCount === undefined ||
        e.wikilinkIds === undefined ||
        e.wikilinkTitles === undefined),
  );
  const needsListCheck = params.listItems.some(
    (i) =>
      (shouldExternalizeListItemBody(i.content) && !i.bodyExternalized) ||
      (i.bodyExternalized &&
        (i.contentPreview === undefined || i.wordCount === undefined)),
  );
  const needsContactCheck = inputContacts.some(
    (c) =>
      (shouldExternalizeContactBio(c.bioHtml) && !c.bodyExternalized) ||
      (c.bodyExternalized &&
        (c.bioPreview === undefined || c.bioWordCount === undefined)) ||
      (shouldExternalizeContactBio(c.bioHtml) && c.bodyExternalized),
  );

  if (needsNoteCheck) {
    const existingNotes = await noteBodiesDb.getAllBodies();
    for (const r of existingNotes) existingNoteBodiesMap.set(r.noteId, r);
  }
  if (needsListCheck) {
    const existingList = await listItemBodiesDb.getAllBodies();
    for (const r of existingList) existingListBodiesMap.set(r.itemId, r);
  }
  if (needsContactCheck) {
    const existingContacts = await contactBodiesDb.getAllBodies();
    for (const r of existingContacts) existingContactBodiesMap.set(r.contactId, r);
  }

  const nextEntries = params.entries.map((entry) => {
    const inlineContent = entry.content || "";
    const shouldExt = shouldExternalizeEntryBody(entry.type, inlineContent);

    if (!shouldExt) {
      // Short log/task/event/timeblock stays inline unless already externalized
      if (entry.bodyExternalized) {
        const existingRec = existingNoteBodiesMap.get(entry.id);
        const content = inlineContent || existingRec?.content || "";
        if (content.length <= LONG_ENTRY_CONTENT_THRESHOLD) {
          return entry;
        }
      }
      return entry;
    }

    const existingRec = existingNoteBodiesMap.get(entry.id);
    const effectiveHtml =
      inlineContent.length > 0 ? inlineContent : existingRec?.content || "";

    if (inlineContent.length > 0) {
      const derived = computeEntryDerivedFields(effectiveHtml);
      noteBodyCache.set(entry.id, effectiveHtml);
      noteBodiesToSave.push({
        noteId: entry.id,
        content: effectiveHtml,
        searchText: derived.searchText,
        updatedAt: entry.updatedAt || entry.createdAt || new Date().toISOString(),
      });
      changed = true;
      return {
        ...entry,
        content: "",
        bodyExternalized: true,
        contentPreview: derived.contentPreview,
        wordCount: derived.wordCount,
        wikilinkIds: derived.wikilinkIds,
        wikilinkTitles: derived.wikilinkTitles,
      };
    }

    if (
      !entry.bodyExternalized ||
      entry.contentPreview === undefined ||
      entry.wordCount === undefined ||
      entry.wikilinkIds === undefined ||
      entry.wikilinkTitles === undefined
    ) {
      const derived = computeEntryDerivedFields(effectiveHtml);
      changed = true;
      return {
        ...entry,
        content: "",
        bodyExternalized: true,
        contentPreview: entry.contentPreview ?? derived.contentPreview,
        wordCount: entry.wordCount ?? derived.wordCount,
        wikilinkIds: entry.wikilinkIds ?? derived.wikilinkIds,
        wikilinkTitles: entry.wikilinkTitles ?? derived.wikilinkTitles,
      };
    }

    return entry;
  });

  const nextListItems = params.listItems.map((item) => {
    const inlineContent = item.content || "";
    if (inlineContent.length > 0) {
      const derived = computeListItemDerivedFields(inlineContent);
      listItemBodyCache.set(item.id, inlineContent);
      listBodiesToSave.push({
        itemId: item.id,
        content: inlineContent,
        searchText: derived.searchText,
        updatedAt: item.updatedAt || item.createdAt || new Date().toISOString(),
      });
      changed = true;
      return {
        ...item,
        content: "",
        bodyExternalized: true,
        contentPreview: derived.contentPreview,
        wordCount: derived.wordCount,
      };
    }

    if (
      item.bodyExternalized &&
      (item.contentPreview === undefined || item.wordCount === undefined)
    ) {
      const existingRec = existingListBodiesMap.get(item.id);
      const derived = computeListItemDerivedFields(existingRec?.content || "");
      changed = true;
      return {
        ...item,
        contentPreview: item.contentPreview ?? derived.contentPreview,
        wordCount: item.wordCount ?? derived.wordCount,
      };
    }

    return item;
  });

  const nextContacts = inputContacts.map((contact) => {
    const inlineBio = contact.bioHtml || "";
    if (inlineBio.length > 0) {
      const derived = computeContactBioDerivedFields(inlineBio);
      contactBodyCache.set(contact.id, inlineBio);
      contactBodiesToSave.push({
        contactId: contact.id,
        bioHtml: inlineBio,
        searchText: derived.searchText,
        updatedAt:
          contact.updatedAt || contact.createdAt || new Date().toISOString(),
      });
      changed = true;
      return {
        ...contact,
        bioHtml: "",
        bodyExternalized: true,
        bioPreview: derived.bioPreview,
        bioWordCount: derived.bioWordCount,
      };
    }

    if (
      contact.bodyExternalized &&
      (contact.bioPreview === undefined || contact.bioWordCount === undefined)
    ) {
      const existingRec = existingContactBodiesMap.get(contact.id);
      const derived = computeContactBioDerivedFields(existingRec?.bioHtml || "");
      changed = true;
      return {
        ...contact,
        bioPreview: contact.bioPreview ?? derived.bioPreview,
        bioWordCount: contact.bioWordCount ?? derived.bioWordCount,
      };
    }

    return contact;
  });

  if (noteBodiesToSave.length > 0) {
    await noteBodiesDb.saveManyBodies(noteBodiesToSave);
  }
  if (listBodiesToSave.length > 0) {
    await listItemBodiesDb.saveManyBodies(listBodiesToSave);
  }
  if (contactBodiesToSave.length > 0) {
    await contactBodiesDb.saveManyBodies(contactBodiesToSave);
  }

  return {
    entries: nextEntries,
    listItems: nextListItems,
    contacts: nextContacts,
    changed,
  };
}

export async function applyPulledNoteBodies(
  records: NoteBodyRecord[],
  mode: "replace" | "merge" = "replace",
  pruneValidIds?: string[],
): Promise<void> {
  if (mode === "replace") {
    noteBodyCache.clear();
    await noteBodiesDb.replaceAllBodies(records);
  } else {
    if (records.length > 0) {
      await noteBodiesDb.saveManyBodies(records);
    }
    if (pruneValidIds !== undefined) {
      const deleted = await noteBodiesDb.pruneBodies(new Set(pruneValidIds));
      for (const id of deleted) noteBodyCache.delete(id);
    }
  }
  for (const rec of records) {
    noteBodyCache.set(rec.noteId, rec.content);
  }
}

export async function applyPulledListItemBodies(
  records: ListItemBodyRecord[],
  mode: "replace" | "merge" = "replace",
  pruneValidIds?: string[],
): Promise<void> {
  if (mode === "replace") {
    listItemBodyCache.clear();
    await listItemBodiesDb.replaceAllBodies(records);
  } else {
    if (records.length > 0) {
      await listItemBodiesDb.saveManyBodies(records);
    }
    if (pruneValidIds !== undefined) {
      const deleted = await listItemBodiesDb.pruneBodies(new Set(pruneValidIds));
      for (const id of deleted) listItemBodyCache.delete(id);
    }
  }
  for (const rec of records) {
    listItemBodyCache.set(rec.itemId, rec.content);
  }
}

export async function applyPulledContactBodies(
  records: ContactBodyRecord[],
  mode: "replace" | "merge" = "replace",
  pruneValidIds?: string[],
): Promise<void> {
  if (mode === "replace") {
    contactBodyCache.clear();
    await contactBodiesDb.replaceAllBodies(records);
  } else {
    if (records.length > 0) {
      await contactBodiesDb.saveManyBodies(records);
    }
    if (pruneValidIds !== undefined) {
      const deleted = await contactBodiesDb.pruneBodies(new Set(pruneValidIds));
      for (const id of deleted) contactBodyCache.delete(id);
    }
  }
  for (const rec of records) {
    contactBodyCache.set(rec.contactId, rec.bioHtml);
  }
}

export async function applyPulledNoteImages(
  images: StoredNoteImage[],
  mode: "replace" | "merge" = "replace",
  pruneValidIds?: string[],
): Promise<void> {
  const regularImages: StoredNoteImage[] = [];
  const contactPhotos: StoredContactPhoto[] = [];

  for (const img of images) {
    if (!img?.id || !img?.dataUrl) continue;
    if (img.id.startsWith(CONTACT_PHOTO_WIRE_PREFIX)) {
      const contactId = img.id.slice(CONTACT_PHOTO_WIRE_PREFIX.length);
      if (contactId) {
        contactPhotos.push({
          contactId,
          dataUrl: img.dataUrl,
          updatedAt: img.createdAt || Date.now(),
        });
      }
    } else {
      regularImages.push(img);
    }
  }

  if (mode === "replace") {
    await Promise.all([
      noteImageDb.replaceAllImages(regularImages),
      contactPhotoDb.replaceAllPhotos(contactPhotos),
    ]);
  } else {
    if (regularImages.length > 0) {
      await noteImageDb.saveManyImages(regularImages);
    }
    if (contactPhotos.length > 0) {
      await contactPhotoDb.saveManyPhotos(contactPhotos);
    }
    if (pruneValidIds !== undefined) {
      const regularValidIds = new Set<string>();
      const contactValidIds = new Set<string>();
      for (const id of pruneValidIds) {
        if (id.startsWith(CONTACT_PHOTO_WIRE_PREFIX)) {
          const cid = id.slice(CONTACT_PHOTO_WIRE_PREFIX.length);
          if (cid) contactValidIds.add(cid);
        } else {
          regularValidIds.add(id);
        }
      }
      await Promise.all([
        noteImageDb.pruneImages(regularValidIds),
        contactPhotoDb.prunePhotos(contactValidIds),
      ]);
    }
  }
}

/**
 * Applies pulled AI Vault conversation bodies while preserving local-only `thinkingText`
 * on matching `(chatId, turnId)` pairs.
 */
export async function applyPulledAiBodies(
  remoteBodies: AiChatBodyRecord[],
  mode: "replace" | "merge" = "replace",
  pruneValidIds?: string[],
): Promise<void> {
  if (mode === "merge") {
    if (remoteBodies.length > 0) {
      const existingRecords = await Promise.all(
        remoteBodies.map((r) => aiVaultDb.getBody(r.chatId)),
      );
      const merged: AiChatBodyRecord[] = remoteBodies.map((rec, idx) => {
        const localRec = existingRecords[idx];
        if (!localRec) return rec;
        const turnMap = new Map<string, string>();
        for (const t of localRec.turns || []) {
          if (t.thinkingText) turnMap.set(t.id, t.thinkingText);
        }
        if (turnMap.size === 0) return rec;
        return {
          ...rec,
          turns: (rec.turns || []).map((t) => {
            const preservedThinking = t.thinkingText ?? turnMap.get(t.id);
            return preservedThinking ? { ...t, thinkingText: preservedThinking } : t;
          }),
        };
      });
      await aiVaultDb.saveManyBodies(merged);
      for (const rec of merged) {
        aiChatBodyCache.set(rec.chatId, rec);
      }
    }
    if (pruneValidIds !== undefined) {
      const deleted = await aiVaultDb.pruneBodies(new Set(pruneValidIds));
      for (const id of deleted) aiChatBodyCache.delete(id);
    }
    return;
  }

  const existing = await aiVaultDb.getAllBodies();
  const thinkingByChatAndTurn = new Map<string, Map<string, string>>();
  for (const rec of existing) {
    const turnMap = new Map<string, string>();
    for (const t of rec.turns || []) {
      if (t.thinkingText) {
        turnMap.set(t.id, t.thinkingText);
      }
    }
    if (turnMap.size > 0) {
      thinkingByChatAndTurn.set(rec.chatId, turnMap);
    }
  }

  const merged: AiChatBodyRecord[] = remoteBodies.map((rec) => {
    const localThinking = thinkingByChatAndTurn.get(rec.chatId);
    if (!localThinking) return rec;
    return {
      ...rec,
      turns: (rec.turns || []).map((t) => {
        const preservedThinking = t.thinkingText ?? localThinking.get(t.id);
        return preservedThinking ? { ...t, thinkingText: preservedThinking } : t;
      }),
    };
  });

  aiChatBodyCache.clear();
  await aiVaultDb.replaceAllBodies(merged);
  for (const rec of merged) {
    aiChatBodyCache.set(rec.chatId, rec);
  }
}

// ============================================================================
// React Hooks
// ============================================================================

export function useEntryContent(
  entry: Pick<Entry, "id" | "content" | "bodyExternalized"> | null | undefined,
): {
  content: string;
  isLoading: boolean;
  isExternalized: boolean;
} {
  const entryId = entry?.id ?? "";
  const isExternalized = Boolean(entry?.bodyExternalized);
  const inlineContent = entry?.content ?? "";

  const [state, setState] = useState<{
    id: string;
    content: string;
    isLoading: boolean;
  }>(() => {
    if (!entryId) return { id: "", content: "", isLoading: false };
    if (!isExternalized) {
      return { id: entryId, content: inlineContent, isLoading: false };
    }
    const cached = noteBodyCache.get(entryId);
    if (cached !== undefined) {
      return { id: entryId, content: cached, isLoading: false };
    }
    return { id: entryId, content: inlineContent, isLoading: true };
  });

  useEffect(() => {
    if (!entryId) {
      setState({ id: "", content: "", isLoading: false });
      return;
    }

    if (!isExternalized) {
      if (inlineContent) noteBodyCache.set(entryId, inlineContent);
      setState({ id: entryId, content: inlineContent, isLoading: false });
      return;
    }

    const cached = noteBodyCache.get(entryId);
    if (cached !== undefined) {
      setState({ id: entryId, content: cached, isLoading: false });
    } else {
      setState((prev) => ({
        id: entryId,
        content: prev.id === entryId ? prev.content : inlineContent,
        isLoading: true,
      }));
    }

    let cancelled = false;
    const loadFromDb = async () => {
      const rec = await noteBodiesDb.getBody(entryId);
      if (cancelled) return;
      const resolved = rec?.content ?? inlineContent ?? "";
      noteBodyCache.set(entryId, resolved);
      setState((prev) =>
        prev.id === entryId && !prev.isLoading && prev.content === resolved
          ? prev
          : { id: entryId, content: resolved, isLoading: false },
      );
    };

    if (cached === undefined) {
      void loadFromDb();
    }

    const handleChange = (e: Event) => {
      const detail = (e as CustomEvent<{ noteId?: string }>).detail;
      if (!detail?.noteId || detail.noteId === entryId) {
        void loadFromDb();
      }
    };
    window.addEventListener(NOTE_BODY_CHANGE_EVENT, handleChange);
    return () => {
      cancelled = true;
      window.removeEventListener(NOTE_BODY_CHANGE_EVENT, handleChange);
    };
  }, [entryId, isExternalized, inlineContent]);

  return {
    content: state.id === entryId ? state.content : "",
    isLoading: state.id === entryId ? state.isLoading : isExternalized,
    isExternalized,
  };
}

export function useListItemContent(
  item: Pick<ListItem, "id" | "content" | "bodyExternalized"> | null | undefined,
): {
  content: string;
  isLoading: boolean;
  isExternalized: boolean;
} {
  const itemId = item?.id ?? "";
  const isExternalized = Boolean(item?.bodyExternalized);
  const inlineContent = item?.content ?? "";

  const [state, setState] = useState<{
    id: string;
    content: string;
    isLoading: boolean;
  }>(() => {
    if (!itemId) return { id: "", content: "", isLoading: false };
    if (!isExternalized) {
      return { id: itemId, content: inlineContent, isLoading: false };
    }
    const cached = listItemBodyCache.get(itemId);
    if (cached !== undefined) {
      return { id: itemId, content: cached, isLoading: false };
    }
    return { id: itemId, content: inlineContent, isLoading: true };
  });

  useEffect(() => {
    if (!itemId) {
      setState({ id: "", content: "", isLoading: false });
      return;
    }

    if (!isExternalized) {
      if (inlineContent) listItemBodyCache.set(itemId, inlineContent);
      setState({ id: itemId, content: inlineContent, isLoading: false });
      return;
    }

    const cached = listItemBodyCache.get(itemId);
    if (cached !== undefined) {
      setState({ id: itemId, content: cached, isLoading: false });
    } else {
      setState((prev) => ({
        id: itemId,
        content: prev.id === itemId ? prev.content : inlineContent,
        isLoading: true,
      }));
    }

    let cancelled = false;
    const loadFromDb = async () => {
      const rec = await listItemBodiesDb.getBody(itemId);
      if (cancelled) return;
      const resolved = rec?.content ?? inlineContent ?? "";
      listItemBodyCache.set(itemId, resolved);
      setState({ id: itemId, content: resolved, isLoading: false });
    };

    void loadFromDb();

    const handleChange = (e: Event) => {
      const detail = (e as CustomEvent<{ itemId?: string }>).detail;
      if (!detail?.itemId || detail.itemId === itemId) {
        void loadFromDb();
      }
    };
    window.addEventListener(LIST_ITEM_BODY_CHANGE_EVENT, handleChange);
    return () => {
      cancelled = true;
      window.removeEventListener(LIST_ITEM_BODY_CHANGE_EVENT, handleChange);
    };
  }, [itemId, isExternalized, inlineContent]);

  return {
    content: state.id === itemId ? state.content : "",
    isLoading: state.id === itemId ? state.isLoading : isExternalized,
    isExternalized,
  };
}

export function useNoteBodiesSearchCache(
  enabled: boolean,
): Map<string, NoteBodyRecord> {
  const [map, setMap] = useState<Map<string, NoteBodyRecord>>(() => new Map());

  useEffect(() => {
    if (!enabled) {
      setMap(new Map());
      return;
    }
    let cancelled = false;
    const load = async () => {
      const all = await noteBodiesDb.getAllBodies();
      if (cancelled) return;
      const next = new Map<string, NoteBodyRecord>();
      for (const rec of all) {
        if (rec?.noteId) next.set(rec.noteId, rec);
      }
      setMap(next);
    };
    void load();

    const onChanged = () => {
      void load();
    };
    window.addEventListener(NOTE_BODY_CHANGE_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(NOTE_BODY_CHANGE_EVENT, onChanged);
    };
  }, [enabled]);

  return map;
}

export function useListItemBodiesSearchCache(
  enabled: boolean,
): Map<string, ListItemBodyRecord> {
  const [map, setMap] = useState<Map<string, ListItemBodyRecord>>(
    () => new Map(),
  );

  useEffect(() => {
    if (!enabled) {
      setMap(new Map());
      return;
    }
    let cancelled = false;
    const load = async () => {
      const all = await listItemBodiesDb.getAllBodies();
      if (cancelled) return;
      const next = new Map<string, ListItemBodyRecord>();
      for (const rec of all) {
        if (rec?.itemId) next.set(rec.itemId, rec);
      }
      setMap(next);
    };
    void load();

    const onChanged = () => {
      void load();
    };
    window.addEventListener(LIST_ITEM_BODY_CHANGE_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(LIST_ITEM_BODY_CHANGE_EVENT, onChanged);
    };
  }, [enabled]);

  return map;
}

export function useContactContent(
  contact:
    | Pick<ContactRecord, "id" | "bioHtml" | "bodyExternalized">
    | null
    | undefined,
): {
  content: string;
  isLoading: boolean;
  isExternalized: boolean;
} {
  const contactId = contact?.id ?? "";
  const isExternalized = Boolean(contact?.bodyExternalized);
  const inlineContent = contact?.bioHtml ?? "";

  const [state, setState] = useState<{
    id: string;
    content: string;
    isLoading: boolean;
  }>(() => {
    if (!contactId) return { id: "", content: "", isLoading: false };
    if (!isExternalized) {
      return { id: contactId, content: inlineContent, isLoading: false };
    }
    const cached = contactBodyCache.get(contactId);
    if (cached !== undefined) {
      return { id: contactId, content: cached, isLoading: false };
    }
    return { id: contactId, content: inlineContent, isLoading: true };
  });

  useEffect(() => {
    if (!contactId) {
      setState({ id: "", content: "", isLoading: false });
      return;
    }

    if (!isExternalized) {
      if (inlineContent) contactBodyCache.set(contactId, inlineContent);
      setState({ id: contactId, content: inlineContent, isLoading: false });
      return;
    }

    const cached = contactBodyCache.get(contactId);
    if (cached !== undefined) {
      setState({ id: contactId, content: cached, isLoading: false });
    } else {
      setState((prev) => ({
        id: contactId,
        content: prev.id === contactId ? prev.content : inlineContent,
        isLoading: true,
      }));
    }

    let cancelled = false;
    const loadFromDb = async () => {
      const rec = await contactBodiesDb.getBody(contactId);
      if (cancelled) return;
      const resolved = rec?.bioHtml ?? inlineContent ?? "";
      contactBodyCache.set(contactId, resolved);
      setState({ id: contactId, content: resolved, isLoading: false });
    };

    void loadFromDb();

    const handleChange = (e: Event) => {
      const detail = (e as CustomEvent<{ contactId?: string }>).detail;
      if (!detail?.contactId || detail.contactId === contactId) {
        void loadFromDb();
      }
    };
    window.addEventListener(CONTACT_BODY_CHANGE_EVENT, handleChange);
    return () => {
      cancelled = true;
      window.removeEventListener(CONTACT_BODY_CHANGE_EVENT, handleChange);
    };
  }, [contactId, isExternalized, inlineContent]);

  return {
    content: state.id === contactId ? state.content : "",
    isLoading: state.id === contactId ? state.isLoading : isExternalized,
    isExternalized,
  };
}

export function useContactBodiesSearchCache(
  enabled: boolean,
): Map<string, ContactBodyRecord> {
  const [map, setMap] = useState<Map<string, ContactBodyRecord>>(
    () => new Map(),
  );

  useEffect(() => {
    if (!enabled) {
      setMap(new Map());
      return;
    }
    let cancelled = false;
    const load = async () => {
      const all = await contactBodiesDb.getAllBodies();
      if (cancelled) return;
      const next = new Map<string, ContactBodyRecord>();
      for (const rec of all) {
        if (rec?.contactId) next.set(rec.contactId, rec);
      }
      setMap(next);
    };
    void load();

    const onChanged = () => {
      void load();
    };
    window.addEventListener(CONTACT_BODY_CHANGE_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(CONTACT_BODY_CHANGE_EVENT, onChanged);
    };
  }, [enabled]);

  return map;
}

export function useAiChatBodiesSearchCache(
  enabled: boolean,
): Map<string, AiChatBodyRecord> {
  const [map, setMap] = useState<Map<string, AiChatBodyRecord>>(
    () => new Map(),
  );

  useEffect(() => {
    if (!enabled) {
      setMap(new Map());
      return;
    }
    let cancelled = false;
    const load = async () => {
      const all = await aiVaultDb.getAllBodies();
      if (cancelled) return;
      const next = new Map<string, AiChatBodyRecord>();
      for (const rec of all) {
        if (rec?.chatId) next.set(rec.chatId, rec);
      }
      setMap(next);
    };
    void load();

    const onChanged = () => {
      void load();
    };
    window.addEventListener(AI_VAULT_BODY_CHANGE_EVENT, onChanged);
    return () => {
      cancelled = true;
      window.removeEventListener(AI_VAULT_BODY_CHANGE_EVENT, onChanged);
    };
  }, [enabled]);

  return map;
}

// Re-export AI Vault body cache refresher for convenience
export { AI_VAULT_BODY_CHANGE_EVENT };

