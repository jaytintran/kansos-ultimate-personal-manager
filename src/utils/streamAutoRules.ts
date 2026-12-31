import type { StreamItem } from '../types';

export type StreamRuleMatchField = 'any' | 'title' | 'channel' | 'url';

export interface StreamAutoRule {
  id: string;
  name: string;
  enabled: boolean;
  matchField: StreamRuleMatchField;
  matchValue: string;
  assignTopic?: string;
  assignFolderIds?: string[];
  assignTags?: string[];
  createdAt: string;
}

export const STREAM_AUTO_RULES_STORAGE_KEY = 'kanso_streamer_auto_rules_v1';

export function loadStreamAutoRules(): StreamAutoRule[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STREAM_AUTO_RULES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((r): r is StreamAutoRule => Boolean(r && typeof r.id === 'string' && typeof r.matchValue === 'string'))
      .map((r) => ({
        id: r.id,
        name: typeof r.name === 'string' && r.name.trim() ? r.name.trim() : r.matchValue.trim(),
        enabled: r.enabled !== false,
        matchField:
          r.matchField === 'title' ||
          r.matchField === 'channel' ||
          r.matchField === 'url' ||
          r.matchField === 'any'
            ? r.matchField
            : 'any',
        matchValue: r.matchValue.trim(),
        assignTopic: typeof r.assignTopic === 'string' && r.assignTopic.trim() ? r.assignTopic.trim() : undefined,
        assignFolderIds: Array.isArray(r.assignFolderIds)
          ? Array.from(new Set(r.assignFolderIds.filter((id): id is string => typeof id === 'string' && id.trim().length > 0)))
          : [],
        assignTags: Array.isArray(r.assignTags)
          ? Array.from(
              new Set(
                r.assignTags
                  .filter((t): t is string => typeof t === 'string')
                  .map((t) => t.trim().toLowerCase().replace(/^#+/, ''))
                  .filter(Boolean),
              ),
            )
          : [],
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      }))
      .filter((r) => r.matchValue.length > 0);
  } catch {
    return [];
  }
}

export function saveStreamAutoRules(rules: StreamAutoRule[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STREAM_AUTO_RULES_STORAGE_KEY, JSON.stringify(rules));
  } catch {
    // Ignore storage errors
  }
}

function getRuleNeedleMatches(
  candidate: { title?: string; channel?: string; url?: string; customLabel?: string },
  rule: StreamAutoRule,
): boolean {
  const rawNeedle = rule.matchValue.trim().toLowerCase();
  if (!rawNeedle) return false;

  // Support comma-separated alternative terms
  const terms = rawNeedle
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
  if (terms.length === 0) return false;

  const titleHay = `${candidate.title || ''} ${candidate.customLabel || ''}`.toLowerCase();
  const channelHay = (candidate.channel || '').toLowerCase();
  const urlHay = (candidate.url || '').toLowerCase();

  const haystack =
    rule.matchField === 'title'
      ? titleHay
      : rule.matchField === 'channel'
        ? channelHay
        : rule.matchField === 'url'
          ? urlHay
          : `${titleHay} ${channelHay} ${urlHay}`;

  return terms.some((term) => haystack.includes(term));
}

export function applyStreamAutoRules<
  T extends Pick<StreamItem, 'title' | 'channel' | 'url' | 'category' | 'tags' | 'folderIds'> & {
    customLabel?: string;
  },
>(stream: T, rules?: StreamAutoRule[]): { stream: T; matchedRuleIds: string[] } {
  const activeRules = (rules ?? loadStreamAutoRules()).filter((r) => r.enabled);
  if (activeRules.length === 0) {
    return { stream, matchedRuleIds: [] };
  }

  let nextCategory = stream.category || '';
  const nextFolders = new Set(stream.folderIds ?? []);
  const nextTags = new Set(
    (stream.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
  );
  const matchedRuleIds: string[] = [];

  for (const rule of activeRules) {
    if (!getRuleNeedleMatches(stream, rule)) continue;
    matchedRuleIds.push(rule.id);
    if (rule.assignTopic && !nextCategory.trim()) {
      nextCategory = rule.assignTopic;
    }
    if (rule.assignFolderIds && rule.assignFolderIds.length > 0) {
      for (const fid of rule.assignFolderIds) nextFolders.add(fid);
    }
    if (rule.assignTags && rule.assignTags.length > 0) {
      for (const tag of rule.assignTags) {
        const clean = tag.trim().toLowerCase().replace(/^#+/, '');
        if (clean) nextTags.add(clean);
      }
    }
  }

  if (matchedRuleIds.length === 0) {
    return { stream, matchedRuleIds };
  }

  return {
    stream: {
      ...stream,
      category: nextCategory,
      folderIds: Array.from(nextFolders),
      tags: Array.from(nextTags),
    },
    matchedRuleIds,
  };
}

export function computeRulePatchesForExisting(
  streams: StreamItem[],
  rules: StreamAutoRule[],
  validFolderIds?: Set<string>,
): Array<{ id: string; patch: Partial<StreamItem> }> {
  const patches: Array<{ id: string; patch: Partial<StreamItem> }> = [];
  for (const s of streams) {
    const { stream: updated, matchedRuleIds } = applyStreamAutoRules(s, rules);
    if (matchedRuleIds.length === 0) continue;

    const filteredFolders = (updated.folderIds ?? []).filter(
      (id) => !validFolderIds || validFolderIds.has(id),
    );
    const prevFolders = s.folderIds ?? [];
    const prevTags = (s.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
    const nextTags = updated.tags ?? [];

    const categoryChanged = (updated.category || '') !== (s.category || '');
    const foldersChanged =
      filteredFolders.length !== prevFolders.length ||
      filteredFolders.some((fid) => !prevFolders.includes(fid));
    const tagsChanged =
      nextTags.length !== prevTags.length ||
      nextTags.some((t) => !prevTags.includes(t));

    if (!categoryChanged && !foldersChanged && !tagsChanged) continue;

    const patch: Partial<StreamItem> = {};
    if (categoryChanged) patch.category = updated.category;
    if (foldersChanged) patch.folderIds = filteredFolders;
    if (tagsChanged) patch.tags = nextTags;
    patches.push({ id: s.id, patch });
  }
  return patches;
}
