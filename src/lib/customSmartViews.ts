import { useCallback, useEffect, useMemo, useState } from "react";
import type { Entry, ListCollection, ListItem, NoteNotebook } from "../types";
import type { AiChatFolder, AiChatRecord } from "../types/aiVault";

export type SmartViewTarget = "notes" | "lists" | "ai_vault";

export type SmartViewMatchMode = "all" | "any";

export type SmartViewRuleField =
  | "title"
  | "container_name"
  | "tag"
  | "topic"
  | "status"
  | "favorite"
  | "pinned"
  | "url"
  | "provider"
  | "platform"
  | "model";

export type SmartViewRuleOperator =
  | "contains"
  | "equals"
  | "starts_with"
  | "not_contains"
  | "is_true"
  | "is_false"
  | "has_value";

export interface CustomSmartViewRule {
  id: string;
  field: SmartViewRuleField;
  operator: SmartViewRuleOperator;
  value: string;
}

export interface CustomSmartView {
  id: string;
  target: SmartViewTarget;
  name: string;
  icon: string;
  color?: string;
  matchMode: SmartViewMatchMode;
  includeNested?: boolean;
  rules: CustomSmartViewRule[];
  createdAt: string;
  updatedAt: string;
}

export const CUSTOM_SMART_VIEWS_STORAGE_KEY = "kanso_custom_smart_views_v1";
const CUSTOM_SMART_VIEWS_EVENT = "kanso:custom-smart-views-updated";

export const SMART_VIEW_TARGET_META: Record<
  SmartViewTarget,
  {
    label: string;
    containerLabel: string;
    itemLabel: string;
    defaultIcon: string;
    fields: SmartViewRuleField[];
  }
> = {
  notes: {
    label: "Notes",
    containerLabel: "Notebook name",
    itemLabel: "notes",
    defaultIcon: "FileText",
    fields: ["title", "container_name", "tag", "topic", "status", "favorite", "pinned", "url"],
  },
  lists: {
    label: "Lists",
    containerLabel: "List / sub-list name",
    itemLabel: "list items",
    defaultIcon: "ListChecks",
    fields: ["title", "container_name", "tag", "topic", "status", "favorite", "url", "provider", "platform"],
  },
  ai_vault: {
    label: "AI Vault",
    containerLabel: "Folder name",
    itemLabel: "AI chats",
    defaultIcon: "MessageSquare",
    fields: ["title", "container_name", "tag", "topic", "favorite", "model", "url"],
  },
};

export const SMART_VIEW_FIELD_META: Record<
  SmartViewRuleField,
  {
    label: string;
    kind: "text" | "boolean" | "enum";
    placeholder: string;
  }
> = {
  title: { label: "Title", kind: "text", placeholder: "e.g. Research" },
  container_name: { label: "Folder / List name", kind: "text", placeholder: "e.g. Books, Courses" },
  tag: { label: "Tag", kind: "text", placeholder: "e.g. finance" },
  topic: { label: "Topic", kind: "text", placeholder: "e.g. design" },
  status: { label: "Status", kind: "enum", placeholder: "Select status" },
  favorite: { label: "Favorite", kind: "boolean", placeholder: "" },
  pinned: { label: "Pinned", kind: "boolean", placeholder: "" },
  url: { label: "URL / Domain", kind: "text", placeholder: "e.g. youtube.com" },
  provider: { label: "Provider", kind: "text", placeholder: "e.g. Coursera, Author" },
  platform: { label: "Platform", kind: "text", placeholder: "e.g. YouTube, Udemy, Kindle" },
  model: { label: "AI Model / Platform", kind: "text", placeholder: "e.g. gemini, claude, gpt" },
};

export const SMART_VIEW_TEXT_OPERATORS: Array<{ id: SmartViewRuleOperator; label: string }> = [
  { id: "contains", label: "contains" },
  { id: "equals", label: "equals" },
  { id: "starts_with", label: "starts with" },
  { id: "not_contains", label: "does not contain" },
  { id: "has_value", label: "is not empty" },
];

export const SMART_VIEW_ENUM_OPERATORS: Array<{ id: SmartViewRuleOperator; label: string }> = [
  { id: "equals", label: "is" },
  { id: "not_contains", label: "is not" },
];

export const SMART_VIEW_BOOLEAN_OPERATORS: Array<{ id: SmartViewRuleOperator; label: string }> = [
  { id: "is_true", label: "is Yes" },
  { id: "is_false", label: "is No" },
];

export const SMART_VIEW_STATUS_OPTIONS: Record<"notes" | "lists", Array<{ value: string; label: string }>> = {
  notes: [
    { value: "inbox", label: "Inbox" },
    { value: "draft", label: "Draft" },
    { value: "active", label: "Active" },
    { value: "evergreen", label: "Evergreen" },
    { value: "archived", label: "Archived" },
  ],
  lists: [
    { value: "inbox", label: "Inbox" },
    { value: "processing", label: "Processing" },
    { value: "done", label: "Done" },
    { value: "evergreen", label: "Evergreen" },
    { value: "maybe-later", label: "Maybe Later" },
    { value: "dropped", label: "Dropped" },
  ],
};

export const SMART_VIEW_COLOR_OPTIONS = [
  "#6366f1",
  "#3b82f6",
  "#0ea5e9",
  "#14b8a6",
  "#10b981",
  "#f59e0b",
  "#f97316",
  "#ef4444",
  "#ec4899",
  "#8b5cf6",
];

export function createSmartViewRule(
  field: SmartViewRuleField = "container_name",
): CustomSmartViewRule {
  const kind = SMART_VIEW_FIELD_META[field].kind;
  const operator: SmartViewRuleOperator =
    kind === "boolean" ? "is_true" : kind === "enum" ? "equals" : "contains";
  return {
    id: `svr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    field,
    operator,
    value: "",
  };
}

export function getOperatorsForField(field: SmartViewRuleField) {
  const kind = SMART_VIEW_FIELD_META[field].kind;
  if (kind === "boolean") return SMART_VIEW_BOOLEAN_OPERATORS;
  if (kind === "enum") return SMART_VIEW_ENUM_OPERATORS;
  return SMART_VIEW_TEXT_OPERATORS;
}

export function getSmartViewFieldLabel(
  field: SmartViewRuleField,
  target: SmartViewTarget,
): string {
  if (field === "container_name") {
    return SMART_VIEW_TARGET_META[target].containerLabel;
  }
  return SMART_VIEW_FIELD_META[field].label;
}

function isValidCustomSmartView(v: unknown): v is CustomSmartView {
  if (!v || typeof v !== "object") return false;
  const candidate = v as Partial<CustomSmartView>;
  return (
    typeof candidate.id === "string" &&
    candidate.id.length > 0 &&
    (candidate.target === "notes" ||
      candidate.target === "lists" ||
      candidate.target === "ai_vault") &&
    typeof candidate.name === "string" &&
    Array.isArray(candidate.rules)
  );
}

export function parseCustomSmartViewsJson(
  raw: string | null | undefined,
): CustomSmartView[] | null {
  if (!raw || typeof raw !== "string") return null;
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return parsed.filter(isValidCustomSmartView);
  } catch {
    return null;
  }
}

function getSmartViewTimestamp(view: CustomSmartView): number {
  const ts = Date.parse(view.updatedAt || view.createdAt || "");
  return Number.isFinite(ts) ? ts : 0;
}

export function mergeCustomSmartViews(
  localViews: CustomSmartView[],
  remoteViews: CustomSmartView[],
): CustomSmartView[] {
  const byId = new Map<string, CustomSmartView>();
  const orderedIds: string[] = [];

  for (const view of localViews) {
    if (!byId.has(view.id)) {
      orderedIds.push(view.id);
    }
    byId.set(view.id, view);
  }

  for (const remote of remoteViews) {
    const existing = byId.get(remote.id);
    if (!existing) {
      orderedIds.push(remote.id);
      byId.set(remote.id, remote);
      continue;
    }
    const remoteTs = getSmartViewTimestamp(remote);
    const localTs = getSmartViewTimestamp(existing);
    if (remoteTs >= localTs) {
      byId.set(remote.id, remote);
    }
  }

  return orderedIds
    .map((id) => byId.get(id))
    .filter((v): v is CustomSmartView => Boolean(v));
}

function readCustomSmartViewsFromStorage(): CustomSmartView[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_SMART_VIEWS_STORAGE_KEY);
    return parseCustomSmartViewsJson(raw) ?? [];
  } catch {
    return [];
  }
}

function writeCustomSmartViewsToStorage(views: CustomSmartView[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CUSTOM_SMART_VIEWS_STORAGE_KEY, JSON.stringify(views));
    window.dispatchEvent(new CustomEvent(CUSTOM_SMART_VIEWS_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function applyMergedCustomSmartViewsFromSync(
  rawRemoteJson: string,
): CustomSmartView[] {
  const localViews = readCustomSmartViewsFromStorage();
  const remoteViews = parseCustomSmartViewsJson(rawRemoteJson);
  if (!remoteViews) return localViews;
  const merged = mergeCustomSmartViews(localViews, remoteViews);
  writeCustomSmartViewsToStorage(merged);
  return merged;
}

export function loadCustomSmartViews(): CustomSmartView[] {
  return readCustomSmartViewsFromStorage();
}

export function saveCustomSmartView(view: CustomSmartView): CustomSmartView[] {
  const current = readCustomSmartViewsFromStorage();
  const idx = current.findIndex((item) => item.id === view.id);
  const next =
    idx >= 0
      ? current.map((item, i) => (i === idx ? view : item))
      : [...current, view];
  writeCustomSmartViewsToStorage(next);
  return next;
}

export function deleteCustomSmartView(id: string): CustomSmartView[] {
  const next = readCustomSmartViewsFromStorage().filter((item) => item.id !== id);
  writeCustomSmartViewsToStorage(next);
  return next;
}

export function reorderCustomSmartViews(
  target: SmartViewTarget,
  orderedTargetIds: string[],
): CustomSmartView[] {
  const current = readCustomSmartViewsFromStorage();
  const targetById = new Map(
    current.filter((v) => v.target === target).map((v) => [v.id, v]),
  );
  const reorderedTarget = orderedTargetIds
    .map((id) => targetById.get(id))
    .filter((v): v is CustomSmartView => Boolean(v));
  const others = current.filter((v) => v.target !== target);
  const next = [...others, ...reorderedTarget];
  writeCustomSmartViewsToStorage(next);
  return next;
}

export function useCustomSmartViews(target?: SmartViewTarget) {
  const [allViews, setAllViews] = useState<CustomSmartView[]>(() =>
    readCustomSmartViewsFromStorage(),
  );

  useEffect(() => {
    const sync = () => setAllViews(readCustomSmartViewsFromStorage());
    const onStorage = (e: StorageEvent) => {
      if (e.key === CUSTOM_SMART_VIEWS_STORAGE_KEY) sync();
    };
    window.addEventListener(CUSTOM_SMART_VIEWS_EVENT, sync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CUSTOM_SMART_VIEWS_EVENT, sync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const views = useMemo(
    () => (target ? allViews.filter((v) => v.target === target) : allViews),
    [allViews, target],
  );

  const upsert = useCallback((view: CustomSmartView) => {
    setAllViews(saveCustomSmartView(view));
  }, []);

  const remove = useCallback((id: string) => {
    setAllViews(deleteCustomSmartView(id));
  }, []);

  const reorder = useCallback((t: SmartViewTarget, orderedIds: string[]) => {
    setAllViews(reorderCustomSmartViews(t, orderedIds));
  }, []);

  return { allViews, views, upsert, remove, reorder };
}

function matchTextValue(
  candidates: string[],
  operator: SmartViewRuleOperator,
  rawQuery: string,
): boolean {
  const query = rawQuery.trim().toLowerCase();
  const normalized = candidates.map((c) => c.trim().toLowerCase()).filter(Boolean);

  if (operator === "has_value") return normalized.length > 0;
  if (!query) return false;

  switch (operator) {
    case "equals":
      return normalized.some((v) => v === query);
    case "starts_with":
      return normalized.some((v) => v.startsWith(query));
    case "not_contains":
      return !normalized.some((v) => v.includes(query));
    case "contains":
    default:
      return normalized.some((v) => v.includes(query));
  }
}

function matchEnumValue(
  value: string,
  operator: SmartViewRuleOperator,
  rawQuery: string,
): boolean {
  const query = rawQuery.trim().toLowerCase();
  const v = value.trim().toLowerCase();
  if (!query) return false;
  if (operator === "not_contains") return v !== query;
  return v === query;
}

function matchBooleanValue(value: boolean, operator: SmartViewRuleOperator): boolean {
  return operator === "is_false" ? !value : value;
}

function evaluateRules(
  view: CustomSmartView,
  evalRule: (rule: CustomSmartViewRule) => boolean,
): boolean {
  if (!view.rules.length) return false;
  return view.matchMode === "any"
    ? view.rules.some(evalRule)
    : view.rules.every(evalRule);
}

function collectAncestorNames<T extends { id: string; parentId?: string | null }>(
  startId: string | null | undefined,
  byId: Map<string, T>,
  getName: (node: T) => string,
  includeNested: boolean,
): string[] {
  if (!startId) return [];
  const names: string[] = [];
  const visited = new Set<string>();
  let currId: string | null | undefined = startId;
  while (currId && !visited.has(currId)) {
    visited.add(currId);
    const node = byId.get(currId);
    if (!node) break;
    names.push(getName(node));
    if (!includeNested) break;
    currId = node.parentId;
  }
  return names;
}

export type CustomSmartViewPropertyTabMode =
  | "status"
  | "topic"
  | "tag"
  | "provider"
  | "platform"
  | "date"
  | "rating";

export type CustomSmartViewTabMode =
  | "root_lists"
  | "lists"
  | "rules"
  | CustomSmartViewPropertyTabMode;

export const CUSTOM_SMART_VIEW_PROPERTY_TAB_MODES: Array<{
  id: CustomSmartViewPropertyTabMode;
  label: string;
  desc: string;
}> = [
  { id: "status", label: "Status", desc: "Group by item status" },
  { id: "topic", label: "Topics", desc: "Group by assigned topics" },
  { id: "tag", label: "Tags", desc: "Group by item tags" },
  { id: "provider", label: "Provider", desc: "Group by provider / author" },
  { id: "platform", label: "Platform", desc: "Group by platform / channel" },
  { id: "date", label: "Date", desc: "Group by due / updated date" },
  { id: "rating", label: "Rating", desc: "Group by star rating" },
];

const VALID_CUSTOM_SMART_VIEW_TAB_MODES = new Set<string>([
  "root_lists",
  "lists",
  "rules",
  "status",
  "topic",
  "tag",
  "provider",
  "platform",
  "date",
  "rating",
]);

const VALID_PROPERTY_TAB_MODES = new Set<string>([
  "status",
  "topic",
  "tag",
  "provider",
  "platform",
  "date",
  "rating",
]);

const CUSTOM_SMART_VIEW_TAB_MODE_STORAGE_KEY =
  "kanso_custom_smart_view_tab_mode_v1";

const CUSTOM_SMART_VIEW_ADDED_TAB_MODES_STORAGE_KEY =
  "kanso_custom_smart_view_added_tab_modes_v1";

export function loadCustomSmartViewTabMode(
  viewId: string,
): CustomSmartViewTabMode {
  if (typeof window === "undefined" || !viewId) return "root_lists";
  try {
    const raw = window.localStorage.getItem(
      CUSTOM_SMART_VIEW_TAB_MODE_STORAGE_KEY,
    );
    if (!raw) return "root_lists";
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const saved = parsed?.[viewId];
    if (typeof saved === "string" && VALID_CUSTOM_SMART_VIEW_TAB_MODES.has(saved)) {
      return saved as CustomSmartViewTabMode;
    }
    return "root_lists";
  } catch {
    return "root_lists";
  }
}

export function saveCustomSmartViewTabMode(
  viewId: string,
  mode: CustomSmartViewTabMode,
): void {
  if (typeof window === "undefined" || !viewId) return;
  try {
    const raw = window.localStorage.getItem(
      CUSTOM_SMART_VIEW_TAB_MODE_STORAGE_KEY,
    );
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    const next = { ...(parsed && typeof parsed === "object" ? parsed : {}), [viewId]: mode };
    window.localStorage.setItem(
      CUSTOM_SMART_VIEW_TAB_MODE_STORAGE_KEY,
      JSON.stringify(next),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCustomSmartViewAddedTabModes(): CustomSmartViewPropertyTabMode[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(
      CUSTOM_SMART_VIEW_ADDED_TAB_MODES_STORAGE_KEY,
    );
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: CustomSmartViewPropertyTabMode[] = [];
    for (const v of parsed) {
      if (
        typeof v === "string" &&
        VALID_PROPERTY_TAB_MODES.has(v) &&
        !seen.has(v)
      ) {
        seen.add(v);
        out.push(v as CustomSmartViewPropertyTabMode);
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function saveCustomSmartViewAddedTabModes(
  modes: CustomSmartViewPropertyTabMode[],
): void {
  if (typeof window === "undefined") return;
  try {
    const unique = Array.from(
      new Set(modes.filter((m) => VALID_PROPERTY_TAB_MODES.has(m))),
    );
    window.localStorage.setItem(
      CUSTOM_SMART_VIEW_ADDED_TAB_MODES_STORAGE_KEY,
      JSON.stringify(unique),
    );
  } catch {
    // Ignore storage quota errors
  }
}

export function formatSmartViewRuleLabel(
  rule: CustomSmartViewRule,
  target: SmartViewTarget,
): string {
  const fieldLabel =
    rule.field === "container_name"
      ? target === "lists"
        ? "List"
        : target === "notes"
          ? "Notebook"
          : "Folder"
      : getSmartViewFieldLabel(rule.field, target);
  const operators = getOperatorsForField(rule.field);
  const opLabel =
    operators.find((o) => o.id === rule.operator)?.label ?? rule.operator;
  const kind = SMART_VIEW_FIELD_META[rule.field].kind;

  if (kind === "boolean" || rule.operator === "has_value") {
    return `${fieldLabel} ${opLabel}`;
  }
  if (kind === "enum" && (target === "notes" || target === "lists")) {
    const statusLabel =
      SMART_VIEW_STATUS_OPTIONS[target].find(
        (opt) => opt.value.toLowerCase() === rule.value.trim().toLowerCase(),
      )?.label ?? rule.value.trim();
    return `${fieldLabel} ${opLabel} ${statusLabel || "—"}`;
  }
  const value = rule.value.trim();
  return value ? `${fieldLabel} ${opLabel} "${value}"` : `${fieldLabel} ${opLabel}`;
}

export function evaluateCustomSmartViewListItemRule(
  rule: CustomSmartViewRule,
  item: ListItem,
  listById: Map<string, ListCollection>,
  includeNested = true,
): boolean {
  switch (rule.field) {
    case "title":
      return matchTextValue([item.title || ""], rule.operator, rule.value);
    case "container_name": {
      const names = collectAncestorNames(
        item.listId,
        listById,
        (l) => l.title || "",
        includeNested,
      );
      return matchTextValue(names, rule.operator, rule.value);
    }
    case "tag":
      return matchTextValue(item.tags || [], rule.operator, rule.value);
    case "topic":
      return matchTextValue(item.topics || [], rule.operator, rule.value);
    case "status":
      return matchEnumValue(item.status || "", rule.operator, rule.value);
    case "favorite":
      return matchBooleanValue(Boolean(item.favorite), rule.operator);
    case "url":
      return matchTextValue([item.url || ""], rule.operator, rule.value);
    case "provider":
      return matchTextValue(
        [item.provider || item.subtitle || ""],
        rule.operator,
        rule.value,
      );
    case "platform":
      return matchTextValue([item.platform || ""], rule.operator, rule.value);
    default:
      return false;
  }
}

export function matchesCustomSmartViewListItem(
  view: CustomSmartView,
  item: ListItem,
  listById: Map<string, ListCollection>,
): boolean {
  const includeNested = view.includeNested !== false;
  return evaluateRules(view, (rule) =>
    evaluateCustomSmartViewListItemRule(rule, item, listById, includeNested),
  );
}

export function matchesCustomSmartViewNote(
  view: CustomSmartView,
  note: Entry,
  notebookById: Map<string, NoteNotebook>,
): boolean {
  const includeNested = view.includeNested !== false;
  return evaluateRules(view, (rule) => {
    switch (rule.field) {
      case "title":
        return matchTextValue([note.title || ""], rule.operator, rule.value);
      case "container_name": {
        const names = collectAncestorNames(
          note.notebookId,
          notebookById,
          (nb) => nb.name || "",
          includeNested,
        );
        return matchTextValue(names, rule.operator, rule.value);
      }
      case "tag":
        return matchTextValue(note.tags || [], rule.operator, rule.value);
      case "topic":
        return matchTextValue(note.identityLabels || [], rule.operator, rule.value);
      case "status": {
        const status = note.archived ? "archived" : note.noteStatus || "active";
        return matchEnumValue(status, rule.operator, rule.value);
      }
      case "favorite":
        return matchBooleanValue(Boolean(note.favorite), rule.operator);
      case "pinned":
        return matchBooleanValue(Boolean(note.pinned), rule.operator);
      case "url":
        return matchTextValue([note.proofUrl || ""], rule.operator, rule.value);
      default:
        return false;
    }
  });
}

export function matchesCustomSmartViewChat(
  view: CustomSmartView,
  chat: AiChatRecord,
  folderById: Map<string, AiChatFolder>,
): boolean {
  const includeNested = view.includeNested !== false;
  return evaluateRules(view, (rule) => {
    switch (rule.field) {
      case "title":
        return matchTextValue([chat.title || ""], rule.operator, rule.value);
      case "container_name": {
        const names = collectAncestorNames(
          chat.folderId,
          folderById,
          (f) => f.name || "",
          includeNested,
        );
        return matchTextValue(names, rule.operator, rule.value);
      }
      case "tag":
        return matchTextValue(chat.tags || [], rule.operator, rule.value);
      case "topic":
        return matchTextValue(chat.topic ? [chat.topic] : [], rule.operator, rule.value);
      case "favorite":
        return matchBooleanValue(Boolean(chat.favorite), rule.operator);
      case "model":
        return matchTextValue(
          [chat.model || "", chat.platform || ""],
          rule.operator,
          rule.value,
        );
      case "url":
        return matchTextValue([chat.sourceUrl || ""], rule.operator, rule.value);
      default:
        return false;
    }
  });
}
